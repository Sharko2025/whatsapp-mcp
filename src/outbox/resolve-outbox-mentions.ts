import type { DatabaseSync } from "node:sqlite";
import type { ThreadSummary } from "../storage/message-read-queries.js";
import type { OutboxMention } from "../storage/outbox-store.js";
import { makeDbJidResolver } from "../storage/whatsapp-directory-store.js";

/**
 * Nhắc tên (@) trong tin gửi vào nhóm. Hàng đợi lưu mỗi chỗ nhắc dạng `[{ uid, pos, len }]` (vị trí + độ dài đoạn
 * "@Tên" trong chữ, đơn vị ký tự JS); lúc gửi daemon đổi thành chữ "@<số>" + danh sách mã người được nhắc mà WhatsApp
 * cần (`outbox-whatsapp-content.ts`). Người gọi (Claude, dashboard) chỉ nói AI và đoạn chữ nào; kho tự tìm vị trí, để
 * không ai phải đếm ký tự. Chặn tag nhầm: người được nhắc phải là thành viên nhóm theo kho, hoặc đã nhắn trong nhóm
 * (kho có thể chưa có đủ danh sách thành viên).
 */
export type MentionRequest = { userId: string; text: string };
export const MAX_MENTIONS = 20;

/**
 * Mã người được nhắc về dạng kho lưu (mã số: `<số>@s.whatsapp.net`). Nhận "84901234567", "84901234567@s.whatsapp.net"
 * hoặc "<lid>@lid" (đổi sang mã số nếu kho biết cặp LID - số). Sai dạng thì null.
 */
export function canonicalMentionId(db: DatabaseSync, raw: string): string | null {
  const id = raw.trim();
  if (/^\d{6,20}$/.test(id)) return `${id}@s.whatsapp.net`;
  if (/^\d{6,20}@s\.whatsapp\.net$/.test(id)) return id;
  if (/^\d{6,24}@lid$/.test(id)) return makeDbJidResolver(db)(id);
  return null;
}

export function resolveOutboxMentions(
  db: DatabaseSync,
  thread: ThreadSummary,
  text: string,
  requests: MentionRequest[] | undefined,
): OutboxMention[] | { error: string } {
  if (!requests || requests.length === 0) return [];
  if (thread.threadType !== "group") return { error: "Chỉ nhắc tên (@) được trong nhóm - tin 1-1 không có nhắc tên." };
  if (requests.length > MAX_MENTIONS) return { error: `Tối đa ${MAX_MENTIONS} người được nhắc tên mỗi tin.` };
  const isMember = db.prepare("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ? LIMIT 1");
  const hasPosted = db.prepare("SELECT 1 FROM messages WHERE thread_id = ? AND sender_id = ? LIMIT 1");
  const mentions: OutboxMention[] = [];
  let cursor = 0;
  for (const r of requests) {
    const uid = canonicalMentionId(db, r.userId);
    if (!uid) return { error: `user_id "${r.userId}" không hợp lệ (phải là số WhatsApp, vd 84901234567@s.whatsapp.net).` };
    if (!r.text.startsWith("@") || r.text.length < 2) return { error: `Đoạn nhắc tên "${r.text}" phải bắt đầu bằng @ (vd "@Mango").` };
    if (!isMember.get(thread.threadId, uid) && !hasPosted.get(thread.threadId, uid)) {
      return { error: `user_id=${r.userId} không phải thành viên nhóm này theo kho - không nhắc tên để tránh tag nhầm người.` };
    }
    const pos = text.indexOf(r.text, cursor);
    if (pos < 0) {
      return { error: `Không thấy "${r.text}" trong nội dung tin (sau chỗ nhắc trước đó) - liệt kê người được nhắc theo đúng thứ tự xuất hiện.` };
    }
    mentions.push({ uid, pos, len: r.text.length });
    cursor = pos + r.text.length;
  }
  return mentions;
}
