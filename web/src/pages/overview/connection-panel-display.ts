import type { ConnectionEvent, ListenerGap } from "../../archive-api-types";
import type { BadgeTone } from "../../shared/ui-bits";
import { overviewCatalog } from "../../i18n/overview.catalog";
import type { Lang } from "../../../../src/shared/i18n/lang";
import { createTranslator } from "../../../../src/shared/i18n/translator";

const tx = (lang: Lang) => createTranslator(overviewCatalog, lang);

/**
 * Chọn và đặt tên những gì hai mục kết nối ở Tổng quan hiện, để mục không dài lê thê:
 * - khoảng mất kết nối dưới 2 phút (khởi động lại daemon, chớp mạng; lần nối lại xin bù tin lỡ) gộp
 *   thành một dòng đếm, chỉ khoảng dài hơn mới liệt kê;
 * - sự kiện "Đăng nhập" bỏ khỏi danh sách: luôn đi liền "Đã kết nối" nên chỉ làm dài thêm.
 * Dữ liệu đầy đủ vẫn nằm trong kho và công cụ MCP `sync_status`; đây chỉ là cách hiện.
 */

export const QUICK_GAP_MS = 2 * 60_000;

const durationMs = (g: ListenerGap, nowMs: number) => (g.to ? Date.parse(g.to) : nowMs) - Date.parse(g.from);

/** Khoảng ngắn đã nối lại, không nghi mất tin */
export function isQuickGap(g: ListenerGap, nowMs: number): boolean {
  return g.to !== null && !g.suspected && durationMs(g, nowMs) < QUICK_GAP_MS;
}

/** Lý do ngắn gọn của một khoảng, hiện thành nhãn */
export function gapReason(g: ListenerGap, lang: Lang): { label: string; tone: BadgeTone } {
  const { t } = tx(lang);
  if (g.suspected) return { label: t("reasonSuspected"), tone: "red" };
  if (g.to === null) return { label: t("reasonNotReconnected"), tone: "amber" };
  if (g.asleep) return { label: t("reasonAsleep"), tone: "gray" };
  if (g.daemonStopped) return { label: t("reasonDaemonStopped"), tone: "gray" };
  if (g.closeCode !== null) return { label: t("reasonNetwork", { code: g.closeCode }), tone: "gray" };
  return { label: t("reasonDisconnected"), tone: "gray" };
}

/**
 * Nhãn "điện thoại đã gửi bù khoảng này chưa" (máy chủ gắn `backfill`): đủ thì yên tâm, có thể thiếu thì chỉ cách lấy lại, chưa rõ
 * (khoảng trước khi kho ghi kết quả lấy bù) thì kèm số tin kho đang có. `title` là chữ hiện khi rê chuột.
 */
export function gapBackfillBadge(g: ListenerGap, lang: Lang): { label: string; tone: BadgeTone; title: string } | null {
  const { t } = tx(lang);
  const count = g.messagesInGap ?? 0;
  if (g.backfill === "filled") {
    return { label: t("backfillFilled", { count }), tone: "green", title: t("backfillFilledTitle", { items: g.backfillItems ?? 0, count }) };
  }
  if (g.backfill === "incomplete") {
    // backfillDetail là chữ máy chủ ghi (theo ngôn ngữ lúc ghi): hiện nguyên văn
    return { label: t("backfillIncomplete"), tone: "amber", title: t("backfillIncompleteTitle", { detail: g.backfillDetail ?? t("backfillStopped"), count }) };
  }
  if (g.backfill === "unknown") {
    return { label: t("backfillUnknown", { count }), tone: "gray", title: t("backfillUnknownTitle", { count }) };
  }
  if (g.backfill === "synced") {
    return { label: t("backfillSynced", { count }), tone: "green", title: t("backfillSyncedTitle", { count }) };
  }
  return null;
}

/** Sự kiện đáng hiện trong danh sách (bỏ "Đăng nhập") */
export function visibleConnectionEvents(events: ConnectionEvent[]): ConnectionEvent[] {
  return events.filter((e) => e.kind !== "login");
}

/**
 * Ghi chú dài do máy chủ ghi bù đổi thành câu ngắn người đọc hiểu ngay. Máy chủ gửi ghi chú theo ngôn ngữ của yêu cầu
 * (tiếng Việt hoặc tiếng Anh) nên nhận theo đầu câu của cả hai; ghi chú khác hiện nguyên văn.
 */
const DAEMON_STOPPED_STARTS = ["Tiến trình dừng đột ngột", "The process stopped suddenly"];
const ASLEEP_STARTS = ["Máy ngủ hoặc tiến trình bị treo", "The computer slept or the process froze"];

export function shortEventDetail(detail: string | null, lang: Lang): string | null {
  if (!detail) return null;
  if (DAEMON_STOPPED_STARTS.some((p) => detail.startsWith(p))) return tx(lang).t("detailDaemonStopped");
  if (ASLEEP_STARTS.some((p) => detail.startsWith(p))) return tx(lang).t("detailAsleep");
  return detail;
}
