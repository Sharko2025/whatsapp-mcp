import { LOCALE, type Lang } from "../../../src/shared/i18n/lang";

/** "1,2 MB" (vi) / "1.2 MB" (en) từ số byte; null/âm thì "-" (server chưa biết cỡ file). `lang` bỏ trống = tiếng Việt */
export function formatFileSize(bytes: number | null | undefined, lang: Lang = "vi"): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toLocaleString(LOCALE[lang], { maximumFractionDigits: value < 10 ? 1 : 0 })} ${units[i]}`;
}
