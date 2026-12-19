import type { TextStyleSpan } from "../storage/message-text-styles.js";

/** Một chỗ nhắc tên trong chữ: `uid` = mã WhatsApp người được nhắc, vị trí theo UTF-16 */
export type Mention = { uid: string; pos: number; len: number };

/** Phần trước @ của mã WhatsApp (số điện thoại hoặc số LID): "84901234567@s.whatsapp.net" -> "84901234567" */
export const jidUser = (jid: string) => jid.split("@")[0]!.split(":")[0]!;

/**
 * WhatsApp không gửi vị trí nhắc tên: chữ chứa "@<số>" và tin kèm danh sách mã được nhắc. Tìm đúng các chữ "@<số>"
 * khớp với một mã trong danh sách (số đứng riêng, không dính số khác).
 */
export function locateMentions(text: string, mentionedJids: readonly string[]): Mention[] {
  if (!mentionedJids.length || !text.includes("@")) return [];
  const byUser = new Map(mentionedJids.map((j) => [jidUser(j), j]));
  const out: Mention[] = [];
  for (const m of text.matchAll(/@(\d{5,})/g)) {
    const uid = byUser.get(m[1]!);
    if (uid && !/\d/.test(text[m.index! + m[0].length] ?? "")) out.push({ uid, pos: m.index!, len: m[0].length });
  }
  return out;
}

const mentionSpan = (start: number, end: number): TextStyleSpan => ({
  start,
  end,
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  color: null,
  size: null,
  mention: true,
});

/**
 * Thay chữ "@<số>" bằng "@" + tên đang hiện cho người đó (tên trong danh bạ điện thoại, không có thì tên họ tự đặt),
 * thêm đoạn tô `mention`, dời các định dạng khác theo. Không biết tên thì giữ "@<số>" (vẫn tô).
 * Chỗ nhắc không trỏ đúng vào chữ bắt đầu bằng "@", tràn chữ hay chồng chỗ nhắc trước thì bỏ qua.
 */
export function withMentionNames(
  text: string,
  spans: TextStyleSpan[],
  mentions: readonly Mention[],
  nameOf: (uid: string) => string | null,
): { text: string; spans: TextStyleSpan[] } {
  const valid = [...mentions]
    .sort((a, b) => a.pos - b.pos)
    .filter((m, i, all) => m.pos + m.len <= text.length && text[m.pos] === "@" && (i === 0 || all[i - 1]!.pos + all[i - 1]!.len <= m.pos));
  if (valid.length === 0) return { text, spans };

  const edits: Array<{ at: number; from: number; to: number }> = [];
  const added: TextStyleSpan[] = [];
  let out = "";
  let cursor = 0;
  for (const m of valid) {
    const name = nameOf(m.uid)?.trim() || null;
    const shown = name ? `@${name}` : text.slice(m.pos, m.pos + m.len);
    out += text.slice(cursor, m.pos);
    added.push(mentionSpan(out.length, out.length + shown.length));
    out += shown;
    if (shown.length !== m.len) edits.push({ at: m.pos, from: m.len, to: shown.length });
    cursor = m.pos + m.len;
  }
  out += text.slice(cursor);

  // Vị trí cũ -> mới: cộng phần chênh của các chỗ nhắc đã đổi nằm trước; rơi vào giữa chỗ nhắc thì về cuối chỗ đó
  const move = (p: number) => {
    let shift = 0;
    for (const e of edits) {
      if (p >= e.at + e.from) shift += e.to - e.from;
      else if (p > e.at) return e.at + shift + e.to;
    }
    return p + shift;
  };
  return { text: out, spans: [...spans.map((s) => ({ ...s, start: move(s.start), end: move(s.end) })), ...added] };
}
