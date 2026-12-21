import { LOCALE, type Lang } from "./lang.js";

/** Định dạng số, ngày giờ, dung lượng theo ngôn ngữ (en-GB / vi-VN). Chuỗi ISO sai thì trả lại nguyên chuỗi. */
export function formatNumber(lang: Lang, n: number, opts?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(LOCALE[lang], opts).format(n);
}

const asDate = (v: string | number | Date) => (v instanceof Date ? v : new Date(v));
const valid = (d: Date) => !Number.isNaN(d.getTime());

/** Ngày: 21/12/2026 */
export function formatDate(lang: Lang, v: string | number | Date, opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit", year: "numeric" }): string {
  const d = asDate(v);
  return valid(d) ? d.toLocaleDateString(LOCALE[lang], opts) : String(v);
}

/** Ngày giờ ngắn: "21/12, 08:30" (en-GB) / "08:30 21/12" (vi-VN) */
export function formatDateTime(
  lang: Lang,
  v: string | number | Date,
  opts: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" },
): string {
  const d = asDate(v);
  return valid(d) ? d.toLocaleString(LOCALE[lang], opts) : String(v);
}

/** Dung lượng: 1,2 GB (vi) / 1.2 GB (en); MB, KB làm tròn */
export function formatBytes(lang: Lang, b: number): string {
  if (b >= 1e9) return `${formatNumber(lang, b / 1e9, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} GB`;
  if (b >= 1e6) return `${formatNumber(lang, Math.round(b / 1e6))} MB`;
  return `${formatNumber(lang, Math.round(b / 1e3))} KB`;
}
