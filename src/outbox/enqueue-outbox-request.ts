import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { AppEnv } from "../config/env-schema.js";
import { inTransaction } from "../shared/db-transaction.js";
import { localWallClockToUtc } from "../shared/local-date-range.js";
import { containsUnsafeControlChars } from "../shared/terminal-safe-text.js";
import { findThread, type ThreadSummary } from "../storage/message-read-queries.js";
import { enqueueOutboxItem, type OutboxCreator, type OutboxFile, type OutboxTextStyle } from "../storage/outbox-store.js";
import { getSendSettings } from "../storage/send-settings-store.js";
import { buildReplyQuote } from "./build-reply-quote.js";
import { checkOutboxStyles } from "./outbox-text-styles.js";
import { resolveOutboxMentions, type MentionRequest } from "./resolve-outbox-mentions.js";
import { outboxT, type OutboxT } from "../i18n/server-text.js";
import type { Lang } from "../shared/i18n/lang.js";

/**
 * Kiểm tra + đưa yêu cầu gửi vào hàng đợi. Dùng CHUNG cho MCP (Claude), dashboard
 * và CLI để mọi đường vào có đúng một bộ luật. Không gọi WhatsApp: daemon gửi sau.
 */
export const MAX_TEXT_LENGTH = 2000;
const MAX_SCHEDULE_DAYS_AHEAD = 60;
/** Câu từ chối khi số đang Chỉ đọc, cho công cụ MCP (dashboard dùng outboxT(lang).t("readOnly")) */
// i18n: phase 3 (MCP)
export const READ_ONLY_ERROR = outboxT().t("readOnly");

export type SendWhen = "now" | "schedule" | "draft";
/**
 * `readOnly` bắt buộc: mọi đường vào phải nói rõ nick đang dùng có được gửi không.
 * `lang`: ngôn ngữ câu lỗi - dashboard truyền theo yêu cầu; MCP / CLI không truyền (BACKEND_TEXT_LANG)
 */
export type EnqueueContext = { db: DatabaseSync; env: AppEnv; readOnly: boolean; now?: () => Date; lang?: Lang };
export type EnqueueResult =
  | { ok: true; ids: number[]; batchId: string | null; notBefore: string | null; warnings: string[] }
  | { ok: false; error: string };

type Common = { when: SendWhen; sendDate?: string; sendTime?: string; note?: string; createdBy: OutboxCreator };

/** `allowEmpty`: tin gửi file thì chữ (chú thích) không bắt buộc */
function checkText(t: OutboxT, rawText: string, allowEmpty = false): string | { error: string } {
  const text = rawText.trim();
  if (!text) return allowEmpty ? "" : { error: t.t("emptyText") };
  if (text.length > MAX_TEXT_LENGTH) return { error: t.t("textTooLong", { length: text.length, max: MAX_TEXT_LENGTH }) };
  if (containsUnsafeControlChars(text)) return { error: t.t("unsafeChars") };
  return text;
}

function checkThread(t: OutboxT, db: DatabaseSync, threadId: string): ThreadSummary | { error: string } {
  return findThread(db, threadId) ?? { error: t.t("threadNotInArchive", { threadId }) };
}

function resolveSchedule(t: OutboxT, ctx: EnqueueContext, c: Common): { notBefore: string | null } | { error: string } {
  if (c.when !== "schedule") return { notBefore: null };
  if (!c.sendDate || !c.sendTime) return { error: t.t("scheduleIncomplete") };
  const iso = localWallClockToUtc(c.sendDate, c.sendTime, ctx.env.ARCHIVE_TIMEZONE);
  if (!iso) return { error: t.t("scheduleInvalid", { date: c.sendDate, time: c.sendTime }) };
  const now = (ctx.now ?? (() => new Date()))().getTime();
  const at = Date.parse(iso);
  if (at <= now) return { error: t.t("schedulePast", { date: c.sendDate, time: c.sendTime }) };
  if (at - now > MAX_SCHEDULE_DAYS_AHEAD * 86_400_000) return { error: t.t("scheduleTooFar", { days: MAX_SCHEDULE_DAYS_AHEAD }) };
  return { notBefore: iso };
}

function isDuplicatePending(db: DatabaseSync, threadId: string, text: string): number | null {
  const row = db
    .prepare("SELECT id FROM outbox WHERE thread_id = ? AND text = ? AND status IN ('draft', 'approved', 'sending') LIMIT 1")
    .get(threadId, text) as { id: number } | undefined;
  return row?.id ?? null;
}

/**
 * Một tin tới một hội thoại (tin lẻ: không trần, không khung giờ); vào nhóm thì có thể nhắc tên (@) người trong nhóm.
 * `replyToMessageId` = số tin trong kho của tin được trả lời (tin mới mang ô trích dẫn tin đó).
 * `styles` = định dạng chữ theo chữ GỐC chưa cắt khoảng trắng (thanh Định dạng tin nhắn của dashboard).
 */
export function enqueueSingle(
  ctx: EnqueueContext,
  req: Common & { threadId: string; text: string; mentions?: MentionRequest[]; replyToMessageId?: number; files?: OutboxFile[]; styles?: unknown },
): EnqueueResult {
  const t = outboxT(ctx.lang);
  if (ctx.readOnly) return { ok: false, error: t.t("readOnly") };
  if (req.note && containsUnsafeControlChars(req.note)) return { ok: false, error: t.t("unsafeChars") };
  const files = req.files ?? [];
  const text = checkText(t, req.text, files.length > 0);
  if (typeof text !== "string") return { ok: false, ...text };
  const styles = checkOutboxStyles(req.styles, req.text, ctx.lang);
  if ("error" in styles) return { ok: false, ...styles };
  const thread = checkThread(t, ctx.db, req.threadId);
  if ("error" in thread) return { ok: false, ...thread };
  const mentions = resolveOutboxMentions(ctx.db, thread, text, req.mentions, ctx.lang);
  if ("error" in mentions) return { ok: false, ...mentions };
  const reply = req.replyToMessageId === undefined ? { quote: null } : buildReplyQuote(ctx.db, thread, req.replyToMessageId, ctx.lang);
  if ("error" in reply) return { ok: false, ...reply };
  const schedule = resolveSchedule(t, ctx, req);
  if ("error" in schedule) return { ok: false, ...schedule };
  // Tin kèm file: cùng chú thích mà khác file là chuyện thường, không coi là trùng
  const dup = files.length === 0 ? isDuplicatePending(ctx.db, thread.threadId, text) : null;
  if (dup) return { ok: false, error: t.t("duplicatePending", { id: dup }) };

  const id = enqueueOutboxItem(ctx.db, {
    threadId: thread.threadId,
    threadType: thread.threadType,
    text,
    mode: "single",
    notBefore: schedule.notBefore,
    batchId: null,
    createdBy: req.createdBy,
    note: req.note?.slice(0, 500) ?? null,
    status: req.when === "draft" ? "draft" : "approved",
    mentions,
    replyTo: reply.quote,
    files,
    styles: styles.styles,
  });
  return { ok: true, ids: [id], batchId: null, notBefore: schedule.notBefore, warnings: [] };
}

/**
 * Lô gửi nhiều người: mỗi người MỘT nội dung riêng (có thể kèm định dạng), tới bạn bè lẫn người chưa kết bạn đã có trong
 * kho (vd tra ra bằng lookup_phones), không nhóm; tất cả hoặc không có gì. Daemon gửi từng tin theo nhịp + khung giờ của lô.
 */
export function enqueueBatch(
  ctx: EnqueueContext,
  req: Common & { items: Array<{ threadId: string; text: string; styles?: unknown }> },
): EnqueueResult {
  // Lô chỉ có ở MCP / CLI: câu riêng của lô chưa dịch
  // i18n: phase 3 (MCP)
  const t = outboxT(ctx.lang);
  if (ctx.readOnly) return { ok: false, error: t.t("readOnly") };
  const settings = getSendSettings(ctx.db, ctx.env);
  if (req.items.length === 0) return { ok: false, error: "Danh sách người nhận trống." };
  if (req.items.length > settings.batchMaxItems) return { ok: false, error: `Tối đa ${settings.batchMaxItems} người mỗi lô.` };
  if (new Set(req.items.map((i) => i.threadId)).size !== req.items.length) {
    return { ok: false, error: "Mỗi người nhận chỉ xuất hiện một lần trong lô." };
  }
  if (req.items.length > 1 && new Set(req.items.map((i) => i.text.trim())).size !== req.items.length) {
    return { ok: false, error: "Mỗi người phải có nội dung RIÊNG (không gửi một nội dung y hệt cho nhiều người)." };
  }
  if (req.note && containsUnsafeControlChars(req.note)) return { ok: false, error: t.t("unsafeChars") };
  const schedule = resolveSchedule(t, ctx, req);
  if ("error" in schedule) return { ok: false, ...schedule };

  const checked: Array<{ thread: ThreadSummary; text: string; styles: OutboxTextStyle[] }> = [];
  for (const item of req.items) {
    const text = checkText(t, item.text);
    const thread = checkThread(t, ctx.db, item.threadId);
    const styles = checkOutboxStyles(item.styles, item.text, ctx.lang);
    const problem =
      typeof text !== "string"
        ? text.error
        : "error" in thread
          ? thread.error
          : thread.threadType === "group"
            ? "là nhóm - lô không gửi vào nhóm (gửi vào nhóm thì dùng tin lẻ)"
            : "error" in styles
              ? styles.error
              : null;
    if (problem) return { ok: false, error: `thread_id=${item.threadId}: ${problem} Không tạo tin nào.` };
    checked.push({ thread: thread as ThreadSummary, text: text as string, styles: "styles" in styles ? styles.styles : [] });
  }

  const batchId = randomUUID();
  const ids = inTransaction(ctx.db, () =>
    checked.map(({ thread, text, styles }) =>
      enqueueOutboxItem(ctx.db, {
        threadId: thread.threadId,
        threadType: thread.threadType,
        text,
        styles,
        mode: "batch",
        notBefore: schedule.notBefore,
        batchId,
        createdBy: req.createdBy,
        note: req.note?.slice(0, 500) ?? null,
        status: req.when === "draft" ? "draft" : "approved",
      }),
    ),
  );
  const warnings =
    req.when === "schedule" && req.sendTime && outsideWindow(req.sendTime, settings.batchWindowStartHour, settings.batchWindowEndHour)
      ? [`giờ hẹn ${req.sendTime} ngoài khung gửi lô ${settings.batchWindowStartHour}h-${settings.batchWindowEndHour}h, lô sẽ đợi khung mở`]
      : [];
  return { ok: true, ids, batchId, notBefore: schedule.notBefore, warnings };
}

function outsideWindow(time: string, start: number, end: number): boolean {
  const hour = Number(time.slice(0, 2));
  return hour < start || hour >= end;
}
