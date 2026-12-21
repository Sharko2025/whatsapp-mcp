import type { Context } from "hono";
import { langFromRequest, type Lang } from "../shared/i18n/lang.js";
import { createTranslator, defineCatalog, type Translator } from "../shared/i18n/translator.js";
import { en as archiveEn } from "./archive-display.en.js";
import { vi as archiveVi } from "./archive-display.vi.js";
import { en as dashboardEn } from "./dashboard-api.en.js";
import { vi as dashboardVi } from "./dashboard-api.vi.js";
import { en as outboxEn } from "./outbox.en.js";
import { vi as outboxVi } from "./outbox.vi.js";
import { en as sessionEn } from "./session.en.js";
import { vi as sessionVi } from "./session.vi.js";

/**
 * Chữ phía server của app người dùng (dashboard + daemon), song ngữ Anh / Việt. Bốn namespace:
 *   dashboardApi (lỗi JSON của route dashboard) · archiveDisplay (thông báo nhóm, "Bạn", nhãn trích dẫn) ·
 *   outbox (từ chối gửi, lỗi tải file, lỗi hàng đợi đã lưu) · session (liên kết, phiên, sự kiện kết nối đã lưu).
 *
 * Ngôn ngữ: route dashboard lấy theo yêu cầu (`requestLang(c)`: cookie `lang` → Accept-Language → tiếng Anh).
 * Đầu ra công cụ MCP: MCP_LANG (tiếng Anh). Chữ sinh ra KHÔNG theo yêu cầu nào (câu daemon ghi vào DB / giữ trong bộ nhớ)
 * dùng BACKEND_TEXT_LANG.
 */

/**
 * Ngôn ngữ của chữ không gắn với yêu cầu nào: câu daemon ghi vào DB / giữ trong bộ nhớ (lỗi gửi, lý do khóa khẩn cấp, sự
 * kiện kết nối...), câu của CLI. Câu đã lưu đổi sang ngôn ngữ người đọc lúc đọc (stored-text.ts), nên dòng cũ tiếng Việt
 * vẫn hiện đúng ở cả hai giao diện. Route dashboard KHÔNG dựa vào giá trị này: luôn truyền `requestLang(c)`.
 */
export const BACKEND_TEXT_LANG: Lang = "en";

/**
 * Ngôn ngữ của mọi chữ công cụ MCP trả cho model (Claude, ChatGPT...): chỉ tiếng Anh. Lệnh MCP truyền rõ giá trị này vào
 * các hàm dùng chung với dashboard (enqueueSingle, readThread, recallProblem...), không dựa vào mặc định.
 */
export const MCP_LANG: Lang = "en";

export const dashboardApiCatalog = defineCatalog(dashboardEn, dashboardVi);
export const archiveDisplayCatalog = defineCatalog(archiveEn, archiveVi);
export const outboxCatalog = defineCatalog(outboxEn, outboxVi);
export const sessionCatalog = defineCatalog(sessionEn, sessionVi);

export type DashboardApiT = Translator<typeof dashboardEn>;
export type ArchiveDisplayT = Translator<typeof archiveEn>;
export type OutboxT = Translator<typeof outboxEn>;
export type SessionT = Translator<typeof sessionEn>;

const cache = new Map<string, Translator<Record<string, string>>>();
function cached<E extends Record<string, string>>(name: string, catalog: { en: E; vi: { readonly [K in keyof E]: string } }, lang: Lang): Translator<E> {
  const id = `${name}:${lang}`;
  let t = cache.get(id);
  if (!t) {
    t = createTranslator(catalog, lang) as unknown as Translator<Record<string, string>>;
    cache.set(id, t);
  }
  return t as unknown as Translator<E>;
}

export const dashboardApiT = (lang: Lang): DashboardApiT => cached("dashboardApi", dashboardApiCatalog, lang);
export const archiveDisplayT = (lang: Lang = BACKEND_TEXT_LANG): ArchiveDisplayT => cached("archiveDisplay", archiveDisplayCatalog, lang);
export const outboxT = (lang: Lang = BACKEND_TEXT_LANG): OutboxT => cached("outbox", outboxCatalog, lang);
export const sessionT = (lang: Lang = BACKEND_TEXT_LANG): SessionT => cached("session", sessionCatalog, lang);

/** Ngôn ngữ của một yêu cầu tới dashboard: cookie `lang` → Accept-Language → tiếng Anh (cùng luật với gateway) */
export const requestLang = (c: Context): Lang => langFromRequest(c.req.header("cookie"), c.req.header("accept-language"));
/** Bộ dịch lỗi JSON của dashboard theo yêu cầu */
export const apiT = (c: Context): DashboardApiT => dashboardApiT(requestLang(c));
