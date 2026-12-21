import { randomUUID } from "node:crypto";
import { inTransaction } from "../shared/db-transaction.js";
import { containsUnsafeControlChars } from "../shared/terminal-safe-text.js";
import { findThread, type ThreadSummary } from "../storage/message-read-queries.js";
import { enqueueOutboxItem, type OutboxCreator } from "../storage/outbox-store.js";
import { MAX_TEXT_LENGTH, type EnqueueContext, type EnqueueResult } from "./enqueue-outbox-request.js";
import { outboxT } from "../i18n/server-text.js";
import type { ArchiveFileDirs } from "./resolve-outbox-files.js";

/**
 * Chuyển tiếp một hay nhiều tin tới nhiều hội thoại, như nút Chuyển tiếp của WhatsApp, kèm lời nhắn tùy chọn. Mỗi tin ở
 * mỗi nơi nhận là MỘT mục riêng trong hàng đợi (cùng mã nhóm `batch_id`), daemon gửi lần lượt theo nhịp tin lẻ, qua
 * cổng gửi (chỉ hội thoại đã có / người trong danh bạ) và kill switch như mọi tin. Ở mỗi nơi: các tin đi theo thứ tự
 * thời gian trong hội thoại gốc, lời nhắn (tin chữ thường) đi cuối.
 * WhatsApp chuyển tiếp NGUYÊN tin (chữ, ảnh, video, file, nhãn dán, vị trí...) - không phải tải file lên lại. Không
 * chuyển được: tin đã xóa với mọi người, thông báo nhóm / hệ thống, tin xem một lần, tin nhập từ máy (không có bản gốc).
 */
export const MAX_FORWARD_TARGETS = 20;
/** Tổng số tin chuyển tiếp một lần (số tin x số nơi, chưa kể lời nhắn) - WhatsApp nghi ngờ chuyển tiếp hàng loạt */
export const MAX_FORWARD_ITEMS = 50;
const NOT_FORWARDABLE_TYPES = new Set(["group_event", "system", "view_once", "call"]);

type SourceRow = { id: number; msg_type: string; recalled_at: string | null; source: string; sent_at: string };

export type ForwardRequest = { messageIds: number[]; threadIds: string[]; note?: string; createdBy: OutboxCreator; /** Giữ cho route dùng chung; WhatsApp chuyển tiếp nguyên tin nên không đọc file */ dirs?: ArchiveFileDirs };
export type ForwardEnqueueResult = (EnqueueResult & { ok: false }) | (EnqueueResult & { ok: true; messages: number; skipped: number });

export function enqueueForward(ctx: EnqueueContext, req: ForwardRequest): ForwardEnqueueResult {
  const t = outboxT(ctx.lang);
  if (ctx.readOnly) return { ok: false, error: t.t("readOnly") };
  const messageIds = [...new Set(req.messageIds)];
  if (messageIds.length === 0) return { ok: false, error: t.t("forwardNoneSelected") };
  if (messageIds.length > MAX_FORWARD_ITEMS) return { ok: false, error: t.t("forwardTooMany", { max: MAX_FORWARD_ITEMS }) };
  const rows = ctx.db
    .prepare(`SELECT id, msg_type, recalled_at, source, sent_at FROM messages WHERE id IN (${messageIds.map(() => "?").join(",")})`)
    .all(...messageIds) as SourceRow[];
  // Theo thứ tự thời gian trong hội thoại gốc, như WhatsApp
  rows.sort((a, b) => (a.sent_at < b.sent_at ? -1 : a.sent_at > b.sent_at ? 1 : a.id - b.id));
  const sources = rows.filter((r) => !r.recalled_at && r.source !== "import" && !NOT_FORWARDABLE_TYPES.has(r.msg_type));
  const messages = sources.length;
  if (sources.length === 0) {
    if (messageIds.length > 1) {
      return { ok: false, error: t.t("forwardNoneForwardable", { count: messageIds.length, reason: t.t("forwardNotForwardable") }) };
    }
    const only = rows[0];
    if (!only) return { ok: false, error: t.t("forwardMessageMissing", { id: messageIds[0]! }) };
    if (only.recalled_at) return { ok: false, error: t.t("forwardRecalled") };
    return { ok: false, error: t.t("forwardNotForwardable") };
  }

  const threadIds = [...new Set(req.threadIds)];
  if (threadIds.length === 0) return { ok: false, error: t.t("forwardNoTargets") };
  if (threadIds.length > MAX_FORWARD_TARGETS) return { ok: false, error: t.t("forwardTooManyTargets", { max: MAX_FORWARD_TARGETS }) };
  const total = messages * threadIds.length;
  if (total > MAX_FORWARD_ITEMS) {
    return {
      ok: false,
      error: t.t("forwardTotalTooMany", { messages, targets: threadIds.length, total, max: MAX_FORWARD_ITEMS }),
    };
  }
  const note = req.note?.trim() ?? "";
  if (note.length > MAX_TEXT_LENGTH) return { ok: false, error: t.t("forwardNoteTooLong", { length: note.length, max: MAX_TEXT_LENGTH }) };
  if (containsUnsafeControlChars(note)) return { ok: false, error: t.t("forwardNoteUnsafe") };

  const targets: ThreadSummary[] = [];
  for (const id of threadIds) {
    const thread = findThread(ctx.db, id);
    if (!thread) return { ok: false, error: t.t("forwardThreadMissing", { threadId: id }) };
    targets.push(thread);
  }

  const batchId = randomUUID();
  const common = { mode: "single" as const, notBefore: null, batchId, createdBy: req.createdBy, note: null, status: "approved" as const };
  // Mỗi nơi: các tin chuyển tiếp theo thứ tự rồi tới lời nhắn (id tăng dần nên vòng gửi đi đúng thứ tự này)
  const ids = inTransaction(ctx.db, () =>
    targets.flatMap((t) => {
      const target = { threadId: t.threadId, threadType: t.threadType };
      const forwarded = sources.map((src) => enqueueOutboxItem(ctx.db, { ...target, ...common, text: "", forwardOf: src.id }));
      return note ? [...forwarded, enqueueOutboxItem(ctx.db, { ...target, ...common, text: note })] : forwarded;
    }),
  );
  return { ok: true, ids, batchId, notBefore: null, warnings: [], messages, skipped: messageIds.length - messages };
}
