import { interpolate } from "../../shared/i18n/interpolate.js";
import { defineCatalog, type TArgs } from "../../shared/i18n/translator.js";
import { en } from "./log.en.js";
import { vi } from "./log.vi.js";

/** Namespace "gatewayLog": sự kiện nhật ký gateway. Không phụ thuộc Node: trang Quản trị cũng import file này. */
export const logCatalog = defineCatalog(en, vi);
export type LogKey = keyof typeof en;
/** Một sự kiện nhật ký: khóa + biến (giá trị là chuỗi) */
export type LogEvent = { key: LogKey; vars: Record<string, string> };

export function logEvent<K extends LogKey>(key: K, ...args: TArgs<typeof en, K>): LogEvent {
  const vars = Object.fromEntries(Object.entries(args[0] ?? {}).map(([k, v]) => [k, String(v)]));
  return { key, vars };
}

export const isLogKey = (k: unknown): k is LogKey => typeof k === "string" && Object.hasOwn(en, k);

/** Chữ tiếng Việt của sự kiện (lưu ở cột text như trước, cho dòng cũ / dòng lệnh) */
export const logTextVi = (e: LogEvent): string => interpolate(vi[e.key], e.vars);
