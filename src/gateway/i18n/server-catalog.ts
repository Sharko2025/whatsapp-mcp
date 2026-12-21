import type { Context } from "hono";
import { langFromRequest, type Lang } from "../../shared/i18n/lang.js";
import { createTranslator, defineCatalog, type TArgs, type Translator } from "../../shared/i18n/translator.js";
import { en } from "./server.en.js";
import { vi } from "./server.vi.js";

/** Namespace "gatewayServer": chữ server trả cho người dùng (lỗi JSON, trang 403, email) */
export const serverCatalog = defineCatalog(en, vi);
export type ServerKey = keyof typeof en;
export type ServerT = Translator<typeof en>;

/** Ngôn ngữ của một yêu cầu: cookie `lang` → Accept-Language → tiếng Anh */
export const requestLang = (c: Context): Lang => langFromRequest(c.req.header("cookie"), c.req.header("accept-language"));
export const serverT = (lang: Lang): ServerT => createTranslator(serverCatalog, lang);
/** Bộ dịch theo yêu cầu */
export const reqT = (c: Context): ServerT => serverT(requestLang(c));

const EN = serverT("en");
const VI = serverT("vi");
/** Chuỗi song ngữ cho email: tiêu đề "English / Tiếng Việt", thân thư tiếng Anh trước, tiếng Việt dưới đường kẻ */
export function bilingualSubject<K extends ServerKey>(key: K, ...args: TArgs<typeof en, K>): string {
  return `${EN.t(key, ...args)} / ${VI.t(key, ...args)}`;
}
export const MAIL_DIVIDER = "\n\n————————————————\n\n";
export function bilingualBody<K extends ServerKey>(key: K, ...args: TArgs<typeof en, K>): string {
  return `${EN.t(key, ...args)}${MAIL_DIVIDER}${VI.t(key, ...args)}`;
}
