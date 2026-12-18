import type { DatabaseSync } from "node:sqlite";
import type { OutboxMention, OutboxTextStyle } from "../storage/outbox-item-mapping.js";
import { bareJid, jidUser } from "./jid.js";
import type { WaKey } from "./whatsapp-port.js";

/**
 * Dựng nội dung gửi WhatsApp từ mục hàng đợi.
 */

/**
 * Khóa GỐC của một tin trong kho (đúng như WhatsApp gửi - kể cả mã LID trong nhóm dùng LID), để thả cảm xúc, xóa với
 * mọi người, báo đã đọc, trả lời. Mã trong kho đã quy về số điện thoại nên không dựng lại khóa từ đó.
 */
export function whatsappKeyOf(db: DatabaseSync, msgId: string): WaKey | null {
  const row = db.prepare("SELECT raw_json, thread_id, sender_id, is_self, thread_type FROM messages WHERE msg_id = ?").get(msgId) as
    | { raw_json: string; thread_id: string; sender_id: string; is_self: number; thread_type: string }
    | undefined;
  if (!row) return null;
  try {
    const k = (JSON.parse(row.raw_json) as { key?: Partial<WaKey> & { remoteJid?: string } }).key;
    if (k?.id && k.remoteJid) return { remoteJid: k.remoteJid, id: k.id, fromMe: k.fromMe === true, participant: k.participant ?? null };
  } catch {
    /* dựng từ cột */
  }
  return { remoteJid: row.thread_id, id: msgId, fromMe: row.is_self === 1, participant: row.thread_type === "group" && row.is_self !== 1 ? row.sender_id : null };
}

/** WAMessage gốc (JSON) của một tin trong kho - để trả lời (ô trích dẫn) và chuyển tiếp nguyên tin */
export function rawMessageOf(db: DatabaseSync, msgId: string): unknown | null {
  const row = db.prepare("SELECT raw_json FROM messages WHERE msg_id = ?").get(msgId) as { raw_json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.raw_json) as unknown;
  } catch {
    return null;
  }
}

/**
 * Nhắc tên: kho / Claude / dashboard soạn "@Tên" ở vị trí `pos`. WhatsApp cần chữ "@<số>" và danh sách mã được nhắc -
 * app của người nhận tự hiện tên theo danh bạ của họ. Đổi từng đoạn "@Tên" thành "@<số>".
 */
export function mentionTextForWhatsApp(text: string, mentions: readonly OutboxMention[]): { text: string; jids: string[] } {
  if (mentions.length === 0) return { text, jids: [] };
  let out = "";
  let cursor = 0;
  const jids: string[] = [];
  for (const m of [...mentions].sort((a, b) => a.pos - b.pos)) {
    if (m.pos < cursor || m.pos + m.len > text.length) continue;
    const jid = bareJid(m.uid.includes("@") ? m.uid : `${m.uid}@s.whatsapp.net`);
    out += text.slice(cursor, m.pos) + `@${jidUser(jid)}`;
    cursor = m.pos + m.len;
    jids.push(jid);
  }
  return { text: out + text.slice(cursor), jids };
}

/**
 * Định dạng từ thanh Định dạng của dashboard (dạng `{start, len, st}` dùng chung với zalo-mcp: b đậm, i nghiêng, s gạch
 * ngang) -> dấu của WhatsApp `*đậm*`, `_nghiêng_`, `~gạch~`. WhatsApp không có màu, cỡ chữ, gạch chân: bỏ. Dấu chỉ đặt
 * khi đoạn không bắt đầu / kết thúc bằng khoảng trắng (WhatsApp không nhận) - khi đó thu đoạn lại.
 */
export function stylesToWhatsAppMarkup(text: string, styles: readonly OutboxTextStyle[]): string {
  if (styles.length === 0) return text;
  const MARK: Record<string, string> = { b: "*", i: "_", s: "~" };
  const opens = new Map<number, string[]>();
  const closes = new Map<number, string[]>();
  for (const s of styles) {
    let start = Math.max(0, s.start);
    let end = Math.min(text.length, s.start + s.len);
    while (start < end && /\s/.test(text[start]!)) start++;
    while (end > start && /\s/.test(text[end - 1]!)) end--;
    if (end <= start) continue;
    for (const code of s.st.split(",").map((c) => c.trim())) {
      const mark = MARK[code];
      if (!mark) continue;
      opens.set(start, [...(opens.get(start) ?? []), mark]);
      // Dấu đóng theo thứ tự ngược dấu mở: *_chữ_*
      closes.set(end, [mark, ...(closes.get(end) ?? [])]);
    }
  }
  let out = "";
  for (let i = 0; i <= text.length; i++) out += (closes.get(i)?.join("") ?? "") + (opens.get(i)?.join("") ?? "") + (text[i] ?? "");
  return out;
}
