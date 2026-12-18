import type { TextStyleSpan } from "../storage/message-text-styles.js";

/**
 * Định dạng chữ của WhatsApp, như app WhatsApp vẽ: `*đậm*`, `_nghiêng_`, `~gạch ngang~`, `` `mã` `` và ```` ```khối mã``` ````;
 * dòng bắt đầu bằng `- ` / `* ` là gạch đầu dòng, `1. ` là đánh số, `> ` là trích dẫn.
 *
 * Quy tắc của WhatsApp: dấu mở phải đứng đầu chữ hoặc sau khoảng trắng / dấu câu, dấu đóng phải dính chữ và đứng
 * trước khoảng trắng / dấu câu / cuối chữ, không xuống dòng ở giữa. Không khớp thì giữ nguyên ký tự (như app).
 *
 * Trả chữ đã bỏ dấu định dạng + các đoạn tô; vị trí theo UTF-16 của chữ mới. Khối mã (```) giữ nguyên bên trong.
 */
export type FormattedText = { text: string; spans: TextStyleSpan[] };

const MARKERS: Record<string, keyof Pick<TextStyleSpan, "bold" | "italic" | "strike">> = { "*": "bold", _: "italic", "~": "strike" };

const blank = (start: number, end: number): TextStyleSpan => ({ start, end, bold: false, italic: false, underline: false, strike: false, color: null, size: null });

const isBoundaryBefore = (ch: string | undefined) => ch === undefined || /[\s.,;:!?()[\]{}"'«»“”‘’\-*_~`]/.test(ch);
const isBoundaryAfter = (ch: string | undefined) => ch === undefined || /[\s.,;:!?()[\]{}"'«»“”‘’\-*_~`]/.test(ch);

export function parseWhatsAppFormatting(input: string): FormattedText {
  if (!/[*_~`]/.test(input)) return { text: input, spans: [] };
  let out = "";
  const spans: TextStyleSpan[] = [];
  let i = 0;
  while (i < input.length) {
    // Khối mã ```...```: không định dạng bên trong
    if (input.startsWith("```", i)) {
      const close = input.indexOf("```", i + 3);
      if (close > i + 3) {
        const inner = input.slice(i + 3, close);
        spans.push({ ...blank(out.length, out.length + inner.length), mono: true });
        out += inner;
        i = close + 3;
        continue;
      }
    }
    const ch = input[i]!;
    if (ch === "`" && isBoundaryBefore(input[i - 1])) {
      const close = input.indexOf("`", i + 1);
      if (close > i + 1 && !input.slice(i + 1, close).includes("\n") && isBoundaryAfter(input[close + 1])) {
        const inner = input.slice(i + 1, close);
        spans.push({ ...blank(out.length, out.length + inner.length), mono: true });
        out += inner;
        i = close + 1;
        continue;
      }
    }
    const style = MARKERS[ch];
    if (style && isBoundaryBefore(input[i - 1]) && input[i + 1] !== undefined && !/\s/.test(input[i + 1]!)) {
      const close = findClose(input, i + 1, ch);
      if (close !== -1) {
        // Định dạng lồng nhau (*_đậm nghiêng_*): định dạng phần trong rồi cộng thêm kiểu ngoài
        const inner = parseWhatsAppFormatting(input.slice(i + 1, close));
        const start = out.length;
        for (const s of inner.spans) spans.push({ ...s, start: s.start + start, end: s.end + start });
        out += inner.text;
        spans.push({ ...blank(start, out.length), [style]: true });
        i = close + 1;
        continue;
      }
    }
    out += ch;
    i++;
  }
  return { text: out, spans: mergeSpans(spans) };
}

function findClose(s: string, from: number, marker: string): number {
  for (let j = from; j < s.length; j++) {
    const c = s[j]!;
    if (c === "\n") return -1;
    if (c === marker && j > from && !/\s/.test(s[j - 1]!) && isBoundaryAfter(s[j + 1])) return j;
  }
  return -1;
}

/** Các đoạn cùng vị trí gộp thành một (đậm + nghiêng trên cùng chữ) */
function mergeSpans(spans: TextStyleSpan[]): TextStyleSpan[] {
  const byRange = new Map<string, TextStyleSpan>();
  for (const s of spans) {
    if (s.end <= s.start) continue;
    const k = `${s.start}:${s.end}`;
    const prev = byRange.get(k);
    byRange.set(
      k,
      prev
        ? {
            ...prev,
            bold: prev.bold || s.bold,
            italic: prev.italic || s.italic,
            strike: prev.strike || s.strike,
            ...(prev.mono || s.mono ? { mono: true } : {}),
          }
        : s,
    );
  }
  return [...byRange.values()].sort((a, b) => a.start - b.start || b.end - a.end);
}

/**
 * Đổi markdown thông dụng (Claude hay viết `**đậm**`, `*nghiêng*`, `~~gạch~~`) sang cú pháp WhatsApp trước khi gửi.
 * Chữ đã đúng cú pháp WhatsApp giữ nguyên.
 */
export function markdownToWhatsApp(md: string): string {
  return md
    .replace(/\*\*(?=\S)([^*\n]+?)(?<=\S)\*\*/g, "\u0000B$1\u0000B")
    .replace(/__(?=\S)([^_\n]+?)(?<=\S)__/g, "\u0000B$1\u0000B")
    .replace(/(^|[^*])\*(?=\S)([^*\n]+?)(?<=\S)\*(?!\*)/g, "$1_$2_")
    .replace(/~~(?=\S)([^~\n]+?)(?<=\S)~~/g, "~$1~")
    .replace(/\u0000B/g, "*");
}
