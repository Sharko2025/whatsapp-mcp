import type { DatabaseSync } from "node:sqlite";
import type { OutboxReplyQuote } from "../storage/outbox-item-mapping.js";
import type { ThreadSummary } from "../storage/message-read-queries.js";
import { outboxT } from "../i18n/server-text.js";
import type { Lang } from "../shared/i18n/lang.js";

/**
 * Tin gửi đi dạng TRẢ LỜI một tin (như vuốt / bấm "Trả lời" trên WhatsApp): tin mới mang ô trích dẫn tin gốc. Chụp
 * sẵn lúc xếp hàng đợi (số tin, key.id, người gửi, chữ); lúc gửi daemon lấy WAMessage gốc trong kho theo key.id.
 */
type Row = { thread_id: string; msg_id: string; sender_id: string; msg_type: string; text: string | null; recalled_at: string | null };

/** Loại tin không phải lời của ai - không trả lời kèm trích dẫn */
const NOT_QUOTABLE: Record<string, "kindGroupEvent" | "kindSystem" | "kindViewOnce"> = {
  group_event: "kindGroupEvent",
  system: "kindSystem",
  view_once: "kindViewOnce",
};

/** `messageId` = số tin trong kho (#N ở read_thread). Lỗi khi tin không thuộc hội thoại này hoặc không trả lời được */
export function buildReplyQuote(
  db: DatabaseSync,
  thread: ThreadSummary,
  messageId: number,
  lang?: Lang,
): { quote: OutboxReplyQuote } | { error: string } {
  const t = outboxT(lang);
  const row = db.prepare("SELECT thread_id, msg_id, sender_id, msg_type, text, recalled_at FROM messages WHERE id = ?").get(messageId) as Row | undefined;
  if (!row || row.thread_id !== thread.threadId) {
    return { error: t.t("replyNotInThread", { id: messageId, threadId: thread.threadId }) };
  }
  if (row.recalled_at) return { error: t.t("replyRecalled", { id: messageId }) };
  const notQuotable = NOT_QUOTABLE[row.msg_type];
  if (notQuotable) return { error: t.t("replyNotQuotable", { id: messageId, kind: t.t(notQuotable) }) };
  return { quote: { messageId, msgId: row.msg_id, senderId: row.sender_id, text: (row.text ?? "").slice(0, 500) } };
}
