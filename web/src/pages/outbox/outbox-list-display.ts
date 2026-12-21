import type { OutboxItem, OutboxListResponse, OutboxStatus } from "../../archive-api-types";
import { dayKey, formatClock, formatDateTime } from "../../shared/format-archive-time";
import { outboxCatalog } from "../../i18n/outbox.catalog";
import type { Lang } from "../../../../src/shared/i18n/lang";
import { chatDayLabel } from "../threads/message-grouping";
import { createTranslator } from "../../../../src/shared/i18n/translator";
import type { en } from "../../i18n/outbox.en";

const tx = (lang: Lang) => createTranslator(outboxCatalog, lang);

/**
 * Quy tắc hiển thị trang Hàng đợi (thuần, test được): tab + số đếm, nhóm tin theo ngày tạo (dải ngày như khung chat), dòng
 * trạng thái kèm giờ ở góc phải mỗi tin, tin nào cần người dùng xử lý (nháp chờ duyệt, gửi lỗi) thì tô nền.
 */

export type OutboxTab = { key: string; labelKey: Extract<keyof typeof en, `tab${string}`>; statuses: OutboxStatus[]; showCount: boolean };

/** "Lỗi" gom cả `rejected` (cổng gửi từ chối, vd trễ quá hạn) - với người dùng cả hai đều là "không gửi được" */
export const OUTBOX_TABS: OutboxTab[] = [
  { key: "all", labelKey: "tabAll", statuses: [], showCount: false },
  { key: "draft", labelKey: "tabDraft", statuses: ["draft"], showCount: true },
  { key: "approved", labelKey: "tabApproved", statuses: ["approved"], showCount: false },
  { key: "sending", labelKey: "tabSending", statuses: ["sending"], showCount: false },
  { key: "sent", labelKey: "tabSent", statuses: ["sent"], showCount: false },
  { key: "failed", labelKey: "tabFailed", statuses: ["failed", "rejected"], showCount: true },
  { key: "cancelled", labelKey: "tabCancelled", statuses: ["cancelled"], showCount: false },
];

/** Số trên tab (chỉ tab cần xử lý: Nháp, Lỗi); 0 thì không hiện */
export function tabCount(tab: OutboxTab, counts: OutboxListResponse["counts"] | null): number {
  if (!tab.showCount || !counts) return 0;
  return tab.statuses.reduce((sum, s) => sum + (counts[s] ?? 0), 0);
}

export type DayGroup = { key: string; label: string; items: OutboxItem[] };

/** Gom theo ngày tạo (danh sách đã xếp mới nhất trước): "Hôm nay", "Hôm qua", "Thứ Năm, 12/03/2026" */
export function groupByDay(items: OutboxItem[], tz: string, lang: Lang, now: Date = new Date()): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const it of items) {
    const key = dayKey(it.createdAt, tz);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.items.push(it);
    else groups.push({ key, label: chatDayLabel(it.createdAt, tz, now, lang), items: [it] });
  }
  return groups;
}

export type StatusTone = "amber" | "blue" | "green" | "red" | "gray";
export type StatusIcon = "draft" | "clock" | "check" | "error" | "recall" | "cancel";
export type StatusLine = { text: string; tone: StatusTone; icon: StatusIcon };

/** Giờ ngắn nếu cùng ngày tạo (đã có dải ngày phía trên), không thì kèm ngày (kèm năm nếu khác năm của `now`) */
function timeNear(iso: string | null, createdAt: string, tz: string, now: Date): string {
  if (!iso) return "";
  return dayKey(iso, tz) === dayKey(createdAt, tz) ? formatClock(iso, tz) : formatDateTime(iso, tz, now);
}

/** Chữ trạng thái góc phải mỗi tin, như "Đã gửi 20:11", "Gửi lúc 08:00 10/11", "Nháp chờ duyệt" */
export function statusLine(it: OutboxItem, tz: string, lang: Lang, now: Date = new Date()): StatusLine {
  const { t } = tx(lang);
  const at = (iso: string | null) => timeNear(iso, it.createdAt, tz, now);
  const join = (label: string, iso: string | null) => [label, at(iso)].filter(Boolean).join(" ");
  if (it.recalledAt) return { text: join(t("statusRecalled"), it.recalledAt), tone: "gray", icon: "recall" };
  if (it.recallRequestedAt && !it.recallError) return { text: t("statusRecalling"), tone: "amber", icon: "recall" };
  switch (it.status) {
    case "draft":
      return { text: t("statusDraft"), tone: "amber", icon: "draft" };
    case "approved":
      return it.notBefore && Date.parse(it.notBefore) > now.getTime()
        ? { text: t("statusSendAt", { time: at(it.notBefore) }), tone: "blue", icon: "clock" }
        : { text: t("statusQueued"), tone: "blue", icon: "clock" };
    case "sending":
      return { text: t("statusSending"), tone: "blue", icon: "clock" };
    case "sent":
      return { text: join(t("statusSent"), it.finishedAt), tone: "green", icon: "check" };
    case "failed":
      return { text: join(t("statusFailed"), it.finishedAt), tone: "red", icon: "error" };
    case "rejected":
      return { text: join(t("statusRejected"), it.finishedAt), tone: "red", icon: "error" };
    default:
      return { text: join(t("statusCancelled"), it.finishedAt), tone: "gray", icon: "cancel" };
  }
}

/** Tin cần người dùng làm gì đó: nháp chờ duyệt (nền vàng), gửi lỗi / bị từ chối (nền đỏ) */
export function attention(it: OutboxItem): "warning" | "danger" | null {
  if (it.status === "draft") return "warning";
  if (it.status === "failed" || it.status === "rejected") return "danger";
  return null;
}

/** Loại tin cạnh tên hội thoại (khóa từ điển): tin lẻ thường không cần nhãn */
export function modeKey(it: OutboxItem): "modeBatch" | "modeForwarded" | "modeSingle" {
  return it.mode === "batch" ? "modeBatch" : it.forwarded ? "modeForwarded" : "modeSingle";
}

/**
 * Hiện nút "Gửi ngay": tin lẻ đã duyệt, giờ hẹn còn ở tương lai (khớp điều kiện POST /api/outbox/:id/send-now). Tin lô
 * gửi theo nhịp và khung giờ riêng nên không có nút này; nháp thì duyệt trước.
 */
export const canSendNow = (it: OutboxItem, now: Date = new Date()): boolean =>
  it.status === "approved" && it.mode === "single" && !!it.notBefore && Date.parse(it.notBefore) > now.getTime();
