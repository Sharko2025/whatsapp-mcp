import type { Lang } from "../../../src/shared/i18n/lang";
import type { SessionState, SessionStatus } from "../archive-api-types";
import { txFor } from "../i18n/cached-translator";
import { sharedCatalog } from "../i18n/shared.catalog";
import { formatClock } from "./format-archive-time";
import type { BadgeTone } from "./ui-bits";

/** Nhãn trạng thái phiên WhatsApp theo ngôn ngữ (sidebar + trang Tài khoản) */
export function sessionStateLabel(state: SessionState, lang: Lang): string {
  return txFor(sharedCatalog, lang).raw(`session_${state}`);
}

const SESSION_STATES: SessionState[] = ["logged_out", "qr_pending", "logging_in", "running", "stopped", "gave_up", "error"];
/** Bản tiếng Việt cố định, giữ cho chỗ gọi cũ; chỗ mới dùng sessionStateLabel(state, lang) */
export const SESSION_STATE_LABEL = Object.fromEntries(SESSION_STATES.map((st) => [st, sessionStateLabel(st, "vi")])) as Record<SessionState, string>;

/**
 * Màu tổng hợp của phiên. "running" mà listener chưa nối thì KHÔNG xanh: đã
 * đăng nhập nhưng không nhận tin nào - chính là lúc kho đang hụt tin.
 */
export function sessionTone(s: SessionStatus | null): BadgeTone {
  if (!s) return "gray";
  switch (s.state) {
    case "running":
      return s.listenerConnected ? "green" : "amber";
    case "qr_pending":
    case "logging_in":
      return "amber";
    case "gave_up":
    case "error":
      return "red";
    default:
      return "gray";
  }
}

/** Câu ngắn cho chân sidebar */
export function sessionShortText(s: SessionStatus | null, lang: Lang): string {
  const { t } = txFor(sharedCatalog, lang);
  if (!s) return t("sessionUnknown");
  if (s.state === "running") return s.listenerConnected ? t("sessionListening") : t("sessionListenerLost");
  return sessionStateLabel(s.state, lang);
}

export const TONE_DOT_CLASS: Record<BadgeTone, string> = {
  // Bảng màu Pebsteel không có xanh lá/vàng/đỏ: chấm chỉ là gợi ý phụ, chữ trạng thái luôn đi kèm (title / Badge có ký hiệu)
  green: "bg-brand-500",
  amber: "bg-brand-200",
  red: "bg-ink",
  blue: "bg-brand-500",
  gray: "bg-line",
};

/**
 * Listener đang chờ tự nối lại (WhatsApp vừa đóng kết nối): "WhatsApp đóng kết nối (mã <mã> - <lý do>),
 * kho tự nối lại lúc 08:30". null khi không ở tình huống đó (đang kết nối, đã dừng, cần đăng nhập lại...).
 */
export function listenerRetryText(s: SessionStatus | null, timeZone: string, lang: Lang = "vi"): string | null {
  if (!s || s.state !== "running" || s.listenerConnected || !s.listenerRetryAt) return null;
  const { t } = txFor(sharedCatalog, lang);
  const code = s.listenerCloseCode;
  const why = code === null ? "" : s.listenerCloseReason ? t("listenerRetryCodeReason", { code, reason: s.listenerCloseReason }) : t("listenerRetryCode", { code });
  return t("listenerRetry", { why, time: formatClock(s.listenerRetryAt, timeZone) });
}
