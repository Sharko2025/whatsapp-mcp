import type { TextStyleSpan } from "../../archive-api-types";

/**
 * Bộ mã định dạng của ô soạn (dạng `{start, len, st}` chung với zalo-mcp): b / i / u / s, 4 màu + màu mặc định, 4 cỡ chữ
 * (Nhỏ 13px, Trung bình 15px = không mã, Lớn 18px, Rất lớn 20px), danh sách, thụt lề. Khi gửi, daemon chỉ giữ đậm / nghiêng /
 * gạch ngang / danh sách / thụt lề (đổi sang dấu WhatsApp, src/whatsapp/outbox-whatsapp-content.ts); màu, cỡ, gạch chân bị bỏ.
 * Module thuần.
 */
export type TextStyle = { start: number; len: number; st: string };
export type TextSize = "small" | "big" | "xbig";

export const ZALO_COLORS = [
  { hex: "db342e", label: "Đỏ" },
  { hex: "f27806", label: "Cam" },
  { hex: "f7b503", label: "Vàng" },
  { hex: "15a85f", label: "Xanh lá" },
] as const;
const PALETTE = new Set<string>(ZALO_COLORS.map((c) => c.hex));
export const isPaletteColor = (hex: string | null | undefined): hex is string => !!hex && PALETTE.has(hex);

/** Thứ tự menu Cỡ chữ; `null` = Trung bình */
export const ZALO_SIZES: ReadonlyArray<{ size: TextSize | null; label: string }> = [
  { size: "xbig", label: "Rất lớn" },
  { size: "big", label: "Lớn" },
  { size: null, label: "Trung bình" },
  { size: "small", label: "Nhỏ" },
];
export const SIZE_CODE: Record<TextSize, string> = { small: "f_13", big: "f_18", xbig: "f_20" };
export const SIZE_PX: Record<TextSize, number> = { small: 13, big: 18, xbig: 20 };

/**
 * Giá trị `fontSize` của execCommand mà ô soạn dùng cho từng cỡ (trình duyệt bọc chữ trong `<font size="N">`, CSS của ô soạn
 * đổi N sang đúng px của `SIZE_PX`). "3" = Trung bình: ô soạn gỡ bỏ thẻ đó ngay sau lệnh.
 */
export const EDITOR_FONT_SIZE: Record<TextSize | "normal", string> = { small: "2", normal: "3", big: "5", xbig: "6" };
export function sizeFromFontAttr(n: string | null): TextSize | null {
  return n === "1" || n === "2" ? "small" : n === "5" ? "big" : n === "6" || n === "7" ? "xbig" : null;
}

/** "#abc", "#aabbcc", "rgb(1, 2, 3)" -> "aabbcc" (chữ thường); không đọc được thì null */
export function colorToHex(value: string | null | undefined): string | null {
  const v = (value ?? "").trim().toLowerCase();
  let m = /^#([0-9a-f]{6})$/.exec(v);
  if (m) return m[1]!;
  m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v);
  if (m) return `${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`;
  const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(v);
  if (!rgb || (rgb[4] !== undefined && Number(rgb[4]) === 0)) return null;
  return [rgb[1], rgb[2], rgb[3]].map((x) => Math.min(255, Number(x)).toString(16).padStart(2, "0")).join("");
}

/** Mã định dạng -> đoạn hiển thị (bong bóng tạm vừa gửi hiện đúng định dạng như tin thật sẽ hiện) */
export function stylesToSpans(styles: TextStyle[], textLength: number): TextStyleSpan[] {
  const spans: TextStyleSpan[] = [];
  for (const s of styles) {
    const end = Math.min(s.start + s.len, textLength);
    if (s.start >= end) continue;
    const span: TextStyleSpan = { start: s.start, end, bold: false, italic: false, underline: false, strike: false, color: null, size: null };
    for (const code of s.st.split(",")) {
      if (code === "b") span.bold = true;
      else if (code === "i") span.italic = true;
      else if (code === "u") span.underline = true;
      else if (code === "s") span.strike = true;
      else if (code.startsWith("c_") && isPaletteColor(code.slice(2))) span.color = `#${code.slice(2)}`;
      else if (code === "f_13") span.size = "small";
      else if (code === "f_18") span.size = "big";
      else if (code === "f_20") span.size = "xbig";
      else if (code === "lst_1") span.list = "bullet";
      else if (code === "lst_2") span.list = "number";
      else if (/^ind_[1-5]0$/.test(code)) span.indent = Number(code.slice(4, -1));
    }
    spans.push(span);
  }
  return spans;
}
