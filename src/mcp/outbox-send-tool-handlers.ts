import type { DatabaseSync } from "node:sqlite";
import type { AppEnv } from "../config/env-schema.js";
import { MCP_LANG } from "../i18n/server-text.js";
import { localizeStoredText } from "../i18n/stored-text.js";
import { enqueueBatch, enqueueSingle, type EnqueueContext } from "../outbox/enqueue-outbox-request.js";
import { markdownToWhatsApp } from "../archive/whatsapp-text-format.js";
import { cancelOutboxItem, getOutboxItem, listOutbox, type OutboxStatus } from "../storage/outbox-store.js";
import { formatLocalTime } from "./format-messages-for-model.js";
import { sendNowAndAwait } from "./send-now-and-await.js";
import { toolError, toolOk, type ToolResult } from "./tool-result.js";

/**
 * Tool GỬI của Claude (người dùng chốt 2026-10-28: Claude gửi ngay khi được bảo).
 * Tool chỉ GHI vào hàng đợi; daemon là nơi duy nhất gọi WhatsApp, qua cổng gửi.
 * `send_message` chờ daemon gửi xong rồi mới trả kết quả thật (đã gửi / lỗi).
 */
export type SendToolContext = {
  db: DatabaseSync;
  env: AppEnv;
  /** Nick đang dùng ở chế độ Chỉ đọc (đọc lại mỗi lần gọi tool) */
  readOnly: boolean;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  /** Chờ daemon gửi xong tối đa bao lâu */
  waitTimeoutMs?: number;
  /** Thư mục media của kho (file đính kèm #N) và thư mục dữ liệu (chặn gửi file nội bộ) - cho send_file */
  readonly mediaRoot?: string;
  /** Nơi chép file của tin hẹn giờ (send_file có send_date / send_time) để file gốc có bị xóa trước giờ gửi vẫn còn */
  readonly outboxFilesDir?: string;
};

const DEFAULT_WAIT_MS = 60_000;
/** Ngữ cảnh xếp hàng của lệnh MCP: câu lỗi luôn bằng tiếng Anh (MCP_LANG) */
export const mcpEnqueueContext = (ctx: SendToolContext): EnqueueContext => ({ db: ctx.db, env: ctx.env, readOnly: ctx.readOnly, now: ctx.now, lang: MCP_LANG });

/** Nhắc tên (@) trong tin vào nhóm: tham số MCP -> yêu cầu của hàng đợi */
export type MentionArg = { user_id: string; text: string };
export const toMentions = (m?: MentionArg[]) => m?.map((x) => ({ userId: x.user_id, text: x.text }));
const mentionNote = (m?: MentionArg[]) => (m?.length ? ` (mentioning ${m.map((x) => x.text).join(", ")})` : "");
const replyNote = (id?: number) => (id === undefined ? "" : `, replying to #${id}`);
/** Tham số chung của tin lẻ: nhắc tên (@) và trả lời một tin (số tin #N ở read_thread) */
type SingleArgs = { thread_id: string; text: string; mentions?: MentionArg[]; reply_to?: number };
/** Chữ Claude viết kiểu markdown (**đậm**, ~~gạch~~) -> cú pháp WhatsApp (*đậm*, ~gạch~); WhatsApp tự vẽ, không cần styles */
export const formattedText = (text: string) => ({ text: markdownToWhatsApp(text), styles: [] as Array<{ start: number; len: number; st: string }> });
const singleReq = (a: SingleArgs) => ({ threadId: a.thread_id, ...formattedText(a.text), mentions: toMentions(a.mentions), replyToMessageId: a.reply_to });

export async function sendMessageTool(ctx: SendToolContext, args: SingleArgs): Promise<ToolResult> {
  return sendNowAndAwait(ctx, singleReq(args), {
    defaultWaitMs: DEFAULT_WAIT_MS,
    describe: (item) => `Sent to thread_id=${item.threadId}${mentionNote(args.mentions)}${replyNote(args.reply_to)}`,
  });
}

export function scheduleMessageTool(
  ctx: SendToolContext,
  args: SingleArgs & { send_date: string; send_time: string; note?: string },
): ToolResult {
  const r = enqueueSingle(mcpEnqueueContext(ctx), {
    ...singleReq(args),
    when: "schedule",
    sendDate: args.send_date,
    sendTime: args.send_time,
    note: args.note,
    createdBy: "mcp",
  });
  if (!r.ok) return toolError(r.error);
  return toolOk(`Scheduled item #${r.ids[0]} for ${formatLocalTime(r.notBefore, ctx.env.ARCHIVE_TIMEZONE)} (${ctx.env.ARCHIVE_TIMEZONE} time).`);
}

export function sendBatchTool(
  ctx: SendToolContext,
  args: { items: Array<{ thread_id: string; text: string }>; send_date?: string; send_time?: string; note?: string },
): ToolResult {
  const scheduled = Boolean(args.send_date || args.send_time);
  const r = enqueueBatch(mcpEnqueueContext(ctx), {
    items: args.items.map((i) => ({ threadId: i.thread_id, ...formattedText(i.text) })),
    when: scheduled ? "schedule" : "now",
    sendDate: args.send_date,
    sendTime: args.send_time,
    note: args.note,
    createdBy: "mcp",
  });
  if (!r.ok) return toolError(r.error);
  const start = r.notBefore ? `starting after ${formatLocalTime(r.notBefore, ctx.env.ARCHIVE_TIMEZONE)}` : "starting now";
  return toolOk(
    `Queued a batch of ${r.ids.length} message(s) (${start}): ${r.ids.map((id) => `#${id}`).join(", ")}. ` +
      "The daemon sends them ONE at a time with gaps, only within the batch window; follow progress with list_outbox." +
      (r.warnings.length ? `\nNote: ${r.warnings.join("; ")}.` : ""),
  );
}

export function draftMessageTool(ctx: SendToolContext, args: SingleArgs & { note?: string }): ToolResult {
  const r = enqueueSingle(mcpEnqueueContext(ctx), { ...singleReq(args), when: "draft", note: args.note, createdBy: "mcp" });
  if (!r.ok) return toolError(r.error);
  return toolOk(`Saved draft #${r.ids[0]}. Not sent: the user reviews it and clicks Approve on the dashboard (Outbox).`);
}

export function listOutboxTool(ctx: SendToolContext, args: { status?: OutboxStatus; limit?: number }): ToolResult {
  const items = listOutbox(ctx.db, { statuses: args.status ? [args.status] : undefined, limit: args.limit ?? 30 });
  if (items.length === 0) return toolOk("The outbox is empty.");
  const tz = ctx.env.ARCHIVE_TIMEZONE;
  const lines = items.map((i) => {
    const when = i.notBefore ? ` scheduled ${formatLocalTime(i.notBefore, tz)}` : "";
    const err = i.error ? ` error: ${localizeStoredText(i.error, MCP_LANG)}` : "";
    const preview = i.text.length > 80 ? `${i.text.slice(0, 80)}...` : i.text;
    const recall = i.recalledAt
      ? ", deleted for everyone"
      : i.recallError
        ? `, delete for everyone failed: ${localizeStoredText(i.recallError, MCP_LANG)}`
        : i.recallRequestedAt
          ? ", waiting to delete for everyone"
          : "";
    const files = i.files.length ? ` [${i.files.length} file(s): ${i.files.map((f) => f.name).join(", ")}]` : "";
    const reply = i.replyTo ? `, replying to #${i.replyTo.messageId}` : i.forwardOf !== null ? `, forwarding #${i.forwardOf}` : "";
    return `#${i.id} [${i.status}${i.mode === "batch" ? ", batch" : ""}${reply}${recall}] -> ${i.threadId}${when}: ${preview}${files}${err}`;
  });
  return toolOk(lines.join("\n"));
}

export function cancelOutboxTool(ctx: SendToolContext, args: { id: number }): ToolResult {
  const item = getOutboxItem(ctx.db, args.id);
  if (!item) return toolError(`There is no item #${args.id}.`);
  if (!cancelOutboxItem(ctx.db, args.id)) {
    return toolError(`Can't cancel #${args.id}: its status is ${item.status} (only draft / approved items can be cancelled).`);
  }
  return toolOk(`Cancelled #${args.id}.`);
}
