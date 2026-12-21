import type { Lang } from "../../../../src/shared/i18n/lang";
import { txFor } from "../../i18n/cached-translator";
import { searchCatalog } from "../../i18n/search.catalog";

/**
 * Khoảng ngày của bộ lọc "Ngày gửi" (ngày theo múi giờ kho, dạng YYYY-MM-DD như API nhận). Module thuần.
 * `preset`: khoảng chọn sẵn nào (để đánh dấu đúng mục kể cả khi đổi ngôn ngữ); khoảng tự chọn thì không có.
 */
export type DatePreset = "today" | "7d" | "30d";
export type DateRange = { from: string; to: string; label: string; preset?: DatePreset };

export const DATE_PRESETS: DatePreset[] = ["today", "7d", "30d"];

const PRESET_KEY = { today: "presetToday", "7d": "preset7d", "30d": "preset30d" } as const;

/** "Hôm nay" / "7 ngày qua" / "30 ngày qua" (tiếng Anh: Today / Last 7 days / Last 30 days) */
export function presetLabel(id: DatePreset, lang: Lang): string {
  return txFor(searchCatalog, lang).t(PRESET_KEY[id]);
}

/** Cộng / trừ ngày trên chuỗi YYYY-MM-DD (tính theo lịch, không dính múi giờ máy) */
export function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10);
}

/** "7 ngày qua" = hôm nay và 6 ngày trước đó */
export function presetRange(id: DatePreset, today: string, lang: Lang): DateRange {
  const back = id === "today" ? 0 : id === "7d" ? 6 : 29;
  return { from: shiftDate(today, -back), to: today, label: presetLabel(id, lang), preset: id };
}

const dm = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** Khoảng tự chọn: đảo lại nếu chọn ngược; nhãn "12/10 - 20/10" (một ngày thì "12/10") */
export function customRange(a: string, b: string): DateRange {
  const [from, to] = a <= b ? [a, b] : [b, a];
  return { from, to, label: from === to ? dm(from) : `${dm(from)} - ${dm(to)}` };
}
