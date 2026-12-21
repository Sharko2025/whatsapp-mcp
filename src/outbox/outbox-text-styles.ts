import { outboxT } from "../i18n/server-text.js";
import type { Lang } from "../shared/i18n/lang.js";

/**
 * Định dạng chữ của tin gửi đi (thanh Định dạng tin nhắn trên dashboard): mỗi mục `{ start, len, st }`, vị trí theo đơn vị
 * UTF-16 của chữ, `st` là các mã cách bằng dấu phẩy.
 *
 * Mã nhận (chỉ những gì WhatsApp hiện được): `b` đậm, `i` nghiêng, `s` gạch ngang; `lst_1` gạch đầu dòng, `lst_2` đánh số
 * (mỗi dòng một mục phủ trọn dòng); `ind_10`..`ind_50` thụt lề 1-5 bậc. Mã lạ, vị trí ngoài chữ thì từ chối cả yêu cầu:
 * định dạng do giao diện của kho dựng, sai là lỗi cần thấy chứ không lặng lẽ bỏ. Lúc gửi đổi sang dấu WhatsApp
 * (`stylesToWhatsAppMarkup`).
 */
export type OutboxTextStyle = { start: number; len: number; st: string };

const CODES = new Set<string>([
  "b",
  "i",
  "s",
  "lst_1",
  "lst_2",
  ...[1, 2, 3, 4, 5].map((n) => `ind_${n}0`),
]);
const MAX_STYLES = 1000;

/**
 * Kiểm định dạng theo chữ GỐC (chưa cắt khoảng trắng) rồi dời về chữ đã cắt hai đầu - chữ lưu vào hàng đợi là chữ đã cắt.
 * Phần nằm trong khoảng trắng bị cắt thì bỏ; mục còn rỗng thì bỏ.
 */
export function checkOutboxStyles(raw: unknown, rawText: string, lang?: Lang): { styles: OutboxTextStyle[] } | { error: string } {
  const t = outboxT(lang);
  if (raw === undefined || raw === null) return { styles: [] };
  if (!Array.isArray(raw)) return { error: t.t("stylesNotList") };
  if (raw.length > MAX_STYLES) return { error: t.t("stylesTooMany", { max: MAX_STYLES }) };
  const lead = rawText.length - rawText.trimStart().length;
  const finalLength = rawText.trim().length;
  const out: OutboxTextStyle[] = [];
  for (const item of raw) {
    const s = item as { start?: unknown; len?: unknown; st?: unknown } | null;
    const start = s?.start;
    const len = s?.len;
    if (!Number.isInteger(start) || !Number.isInteger(len) || (start as number) < 0 || (len as number) <= 0 || typeof s?.st !== "string") {
      return { error: t.t("styleInvalid") };
    }
    if ((start as number) + (len as number) > rawText.length) return { error: t.t("styleOutOfRange") };
    const codes = s.st.split(",");
    if (codes.some((c) => !CODES.has(c)) || new Set(codes).size !== codes.length) return { error: t.t("styleUnknownCode", { code: s.st.slice(0, 40) }) };
    const from = Math.max(0, (start as number) - lead);
    const to = Math.min(finalLength, (start as number) + (len as number) - lead);
    if (to > from) out.push({ start: from, len: to - from, st: s.st });
  }
  return { styles: out };
}
