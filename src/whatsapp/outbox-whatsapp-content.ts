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
 * Định dạng từ thanh Định dạng của dashboard (dạng `{start, len, st}`: b đậm, i nghiêng, s gạch ngang) -> dấu của WhatsApp
 * `*đậm*`, `_nghiêng_`, `~gạch~`; gạch đầu dòng / đánh số / thụt lề -> `- `, `1. `, hai dấu cách mỗi bậc (WhatsApp tự vẽ danh
 * sách). Mã khác (màu, cỡ chữ, gạch chân của tin đã xếp hàng từ bản trước) bỏ. Dấu chỉ đặt
 * khi đoạn không bắt đầu / kết thúc bằng khoảng trắng (WhatsApp không nhận) - khi đó thu đoạn lại.
 */
export function stylesToWhatsAppMarkup(text: string, styles: readonly OutboxTextStyle[]): string {
  if (styles.length === 0) return text;
  const MARK: Record<string, string> = { b: "*", i: "_", s: "~" };
  const opens = new Map<number, string[]>();
  const closes = new Map<number, string[]>();
  // Danh sách / thụt lề phủ cả dòng: ghi theo vị trí đầu dòng
  const lineOf = (pos: number) => text.lastIndexOf("\n", pos - 1) + 1;
  const lines = new Map<number, { list: "bullet" | "number" | null; indent: number }>();
  const lineMeta = (pos: number) => {
    const at = lineOf(pos);
    const cur = lines.get(at) ?? { list: null, indent: 0 };
    lines.set(at, cur);
    return cur;
  };
  for (const s of styles) {
    const codes = s.st.split(",").map((c) => c.trim());
    for (const code of codes) {
      if (code === "lst_1") lineMeta(s.start).list = "bullet";
      else if (code === "lst_2") lineMeta(s.start).list = "number";
      else if (/^ind_[1-5]0$/.test(code)) lineMeta(s.start).indent = Number(code[4]);
    }
    let start = Math.max(0, s.start);
    let end = Math.min(text.length, s.start + s.len);
    while (start < end && /\s/.test(text[start]!)) start++;
    while (end > start && /\s/.test(text[end - 1]!)) end--;
    if (end <= start) continue;
    for (const code of codes) {
      const mark = MARK[code];
      if (!mark) continue;
      opens.set(start, [...(opens.get(start) ?? []), mark]);
      // Dấu đóng theo thứ tự ngược dấu mở: *_chữ_*
      closes.set(end, [mark, ...(closes.get(end) ?? [])]);
    }
  }
  // Đánh số: đếm lại từ 1 cho mỗi đoạn danh sách số liền nhau (theo từng bậc thụt lề)
  const counters = new Map<number, number>();
  const prefixOf = (pos: number): string => {
    const m = lines.get(pos);
    if (!m || (!m.list && !m.indent)) {
      counters.clear();
      return "";
    }
    for (const lvl of [...counters.keys()]) if (lvl > m.indent) counters.delete(lvl);
    const pad = "  ".repeat(m.indent);
    if (m.list === "bullet") return `${pad}- `;
    if (m.list === "number") {
      const n = (counters.get(m.indent) ?? 0) + 1;
      counters.set(m.indent, n);
      return `${pad}${n}. `;
    }
    return pad;
  };
  let out = "";
  for (let i = 0; i <= text.length; i++) {
    const prefix = i < text.length && (i === 0 || text[i - 1] === "\n") ? prefixOf(i) : "";
    out += (closes.get(i)?.join("") ?? "") + prefix + (opens.get(i)?.join("") ?? "") + (text[i] ?? "");
  }
  return out;
}
