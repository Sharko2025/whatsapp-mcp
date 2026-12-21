import type { Lang } from "../../../src/shared/i18n/lang";
import { txFor } from "../i18n/cached-translator";
import { sharedCatalog } from "../i18n/shared.catalog";

/** Tên app trên tab trình duyệt (trước là "Kho WhatsApp") */
export const APP_TAB_NAME = "WhatsApp MCP";

/**
 * Tên tab: "(3) PEB IT NTB Bao · WhatsApp MCP". Số trong ngoặc = số HỘI THOẠI có tin chưa đọc; `page` = hội thoại
 * đang mở hoặc tên trang (Hàng đợi gửi, Tổng quan), null = chỉ tên app.
 */
export function tabTitle(unreadThreads: number, page: string | null): string {
  const base = page?.trim() ? `${page.trim()} · ${APP_TAB_NAME}` : APP_TAB_NAME;
  return unreadThreads > 0 ? `(${unreadThreads}) ${base}` : base;
}

/** Chữ trên chấm đỏ của icon tab: ô 16px chỉ vừa một chữ số, quá 9 ghi "9+"; 0 = không vẽ chấm */
export function faviconBadgeLabel(unreadThreads: number): string {
  if (unreadThreads <= 0) return "";
  return unreadThreads > 9 ? "9+" : String(unreadThreads);
}

/** Số đỏ trên avatar ở danh sách hội thoại: quá 5 ghi "5+"; 0 = không vẽ */
export function threadBadgeLabel(unreadCount: number): string {
  if (unreadCount <= 0) return "";
  return unreadCount > 5 ? "5+" : String(unreadCount);
}

/** Tên trang (không phải hội thoại) theo đường dẫn, theo ngôn ngữ; null = chỉ tên app */
export function routeTabLabel(pathname: string, lang: Lang): string | null {
  const { t } = txFor(sharedCatalog, lang);
  if (pathname.startsWith("/outbox")) return t("tabOutbox");
  if (pathname.startsWith("/overview")) return t("tabOverview");
  if (pathname.startsWith("/whatsapp")) return t("tabWhatsApp");
  return null;
}
