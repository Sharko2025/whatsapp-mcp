import type { DatabaseSync } from "node:sqlite";
import type { OutboxReplyQuote } from "../storage/outbox-item-mapping.js";
import type { ThreadSummary } from "../storage/message-read-queries.js";

/**
 * Tin gửi đi dạng TRẢ LỜI một tin (như vuốt / bấm "Trả lời" trên WhatsApp): tin mới mang ô trích dẫn tin gốc. Chụp
 * sẵn lúc xếp hàng đợi (số tin, key.id, người gửi, chữ); lúc gửi daemon lấy WAMessage gốc trong kho theo key.id.
 */
type Row = { thread_id: string; msg_id: string; sender_id: string; msg_type: string; text: string | null; recalled_at: string | null };

/** Loại tin không phải lời của ai - không trả lời kèm trích dẫn */
const NOT_QUOTABLE: Record<string, string> = {
  group_event: "thông báo nhóm",
  system: "tin hệ thống",
  view_once: "tin xem một lần",
};

/** `messageId` = số tin trong kho (#N ở read_thread). Lỗi khi tin không thuộc hội thoại này hoặc không trả lời được */
export function buildReplyQuote(db: DatabaseSync, thread: ThreadSummary, messageId: number): { quote: OutboxReplyQuote } | { error: string } {
  const row = db.prepare("SELECT thread_id, msg_id, sender_id, msg_type, text, recalled_at FROM messages WHERE id = ?").get(messageId) as Row | undefined;
  if (!row || row.thread_id !== thread.threadId) {
    return { error: `Không thấy tin #${messageId} trong hội thoại thread_id=${thread.threadId} (lấy số tin ở read_thread).` };
  }
  if (row.recalled_at) return { error: `Tin #${messageId} đã bị xóa với mọi người - không trả lời được.` };
  const notQuotable = NOT_QUOTABLE[row.msg_type];
  if (notQuotable) return { error: `Tin #${messageId} là ${notQuotable} - không trả lời kèm trích dẫn được.` };
  return { quote: { messageId, msgId: row.msg_id, senderId: row.sender_id, text: (row.text ?? "").slice(0, 500) } };
}
