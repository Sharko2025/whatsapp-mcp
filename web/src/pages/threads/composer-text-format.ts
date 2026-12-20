import type { TextStyleSpan } from "../../archive-api-types";

/**
 * Bộ mã định dạng của ô soạn (dạng `{start, len, st}`): `b` đậm, `i` nghiêng, `s` gạch ngang, danh sách, thụt lề - chỉ những
 * gì WhatsApp hiện được. Khi gửi, daemon đổi sang dấu WhatsApp (src/whatsapp/outbox-whatsapp-content.ts). Module thuần.
 */
export type TextStyle = { start: number; len: number; st: string };

/** Mã định dạng -> đoạn hiển thị (bong bóng tạm vừa gửi hiện đúng định dạng như tin thật sẽ hiện) */
export function stylesToSpans(styles: TextStyle[], textLength: number): TextStyleSpan[] {
  const spans: TextStyleSpan[] = [];
  for (const s of styles) {
    const end = Math.min(s.start + s.len, textLength);
    if (s.start >= end) continue;
    const span: TextStyleSpan = { start: s.start, end, bold: false, italic: false, strike: false };
    for (const code of s.st.split(",")) {
      if (code === "b") span.bold = true;
      else if (code === "i") span.italic = true;
      else if (code === "s") span.strike = true;
      else if (code === "lst_1") span.list = "bullet";
      else if (code === "lst_2") span.list = "number";
      else if (/^ind_[1-5]0$/.test(code)) span.indent = Number(code.slice(4, -1));
    }
    spans.push(span);
  }
  return spans;
}
