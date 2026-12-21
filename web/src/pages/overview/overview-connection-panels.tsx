import { useState } from "react";
import type { ConnectionEvent, ListenerGap } from "../../archive-api-types";
import { useArchiveTimeZone } from "../../layout/dashboard-shell-context";
import { IconSignal } from "../../shared/dashboard-icons";
import { IconClock } from "../../shared/action-and-media-icons";
import { eventKindInfo } from "../../shared/archive-status-labels";
import { formatClock, formatDateTime, formatDuration } from "../../shared/format-archive-time";
import { Badge, EmptyState, SectionCard } from "../../shared/ui-bits";
import { useOverviewT } from "../../i18n/overview.catalog";
import { gapBackfillBadge, gapReason, isQuickGap, QUICK_GAP_MS, shortEventDetail, visibleConnectionEvents } from "./connection-panel-display";

/** Nút chữ nhỏ cuối mục: "Xem tất cả" / "Thu gọn" */
function ToggleMore({ expanded, total, onToggle }: { expanded: boolean; total: number; onToggle: () => void }) {
  const { t } = useOverviewT();
  return (
    <button type="button" onClick={onToggle} className="text-[13px] font-bold text-brand-600 hover:underline">
      {expanded ? t("showLess") : t("showAll", { total })}
    </button>
  );
}

/** "12/03 08:00 - 13/03 10:30"; cùng ngày thì vế sau chỉ còn giờ: "12/03 09:15 - 09:20" */
function gapRange(g: ListenerGap, tz: string, ongoing: (from: string) => string): string {
  const from = formatDateTime(g.from, tz);
  if (!g.to) return ongoing(from);
  const to = formatDateTime(g.to, tz);
  return from.split(" ")[0] === to.split(" ")[0] ? `${from} - ${formatClock(g.to, tz)}` : `${from} - ${to}`;
}

/**
 * Khoảng listener không nghe được tin trong 7 ngày, mỗi khoảng một dòng: giờ, lý do, thời lượng. Thẻ cao cố định (bằng khung
 * Kho lưu trữ + Hàng đợi), danh sách cuộn bên trong. Khoảng dưới 2 phút (khởi động lại daemon, chớp mạng) ẩn, gộp thành dòng đếm
 * ghim ở đáy kèm "Xem tất cả" (mở ra ngay trong vùng cuộn, thẻ không dài ra); khoảng nghi mất tin (`suspected`) tô đỏ - đó là
 * chỗ kho có thể đang thiếu tin mà không ai biết nếu không nhìn vào đây.
 */
export function ListenerGapsPanel({ gaps }: { gaps: ListenerGap[] }) {
  const tz = useArchiveTimeZone();
  const { t, tp, lang } = useOverviewT();
  const [expanded, setExpanded] = useState(false);
  const now = Date.now();
  const suspected = gaps.filter((g) => g.suspected).length;
  const notable = gaps.filter((g) => !isQuickGap(g, now));
  const quickCount = gaps.length - notable.length;
  const shown = expanded ? gaps : notable;
  const footer =
    quickCount > 0 ? (
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-[12.5px] text-ink-soft">
        <span>{expanded ? "" : t("hiddenQuick", { count: quickCount, minutes: QUICK_GAP_MS / 60_000 })}</span>
        <ToggleMore expanded={expanded} total={gaps.length} onToggle={() => setExpanded((v) => !v)} />
      </div>
    ) : undefined;
  return (
    <SectionCard
      icon={IconClock}
      title={t("gapsTitle")}
      subtitle={t("gapsSub")}
      aside={suspected > 0 ? <Badge tone="red">{tp("suspectedGaps", suspected)}</Badge> : undefined}
      fill
      footer={footer}
    >
      {gaps.length === 0 ? (
        <EmptyState text={t("noGaps")} />
      ) : shown.length === 0 ? (
        <p className="py-2 text-[13px] text-ink-soft">{t("onlyQuick", { minutes: QUICK_GAP_MS / 60_000 })}</p>
      ) : (
        <ul className="divide-y divide-line">
          {shown.map((g, i) => {
            const reason = gapReason(g, lang);
            const backfill = gapBackfillBadge(g, lang);
            return (
              <li
                key={`${g.from}-${i}`}
                className={`flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-[13px] ${g.suspected ? "font-bold text-ink" : "text-ink"}`}
              >
                <span className="whitespace-nowrap font-bold tabular-nums">{gapRange(g, tz, (from) => t("gapOngoing", { from }))}</span>
                <Badge tone={reason.tone}>{reason.label}</Badge>
                {backfill && (
                  <span title={backfill.title}>
                    <Badge tone={backfill.tone}>{backfill.label}</Badge>
                  </span>
                )}
                <span className="ml-auto whitespace-nowrap text-[12px] tabular-nums text-ink-soft">{formatDuration(g.from, g.to, lang)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}

/**
 * Lần mất / có kết nối gần nhất của phiên WhatsApp (bỏ "Đăng nhập" - luôn đi liền "Đã kết nối"). Thẻ cao cố định, hiện hết các sự
 * kiện server trả về trong vùng cuộn (không cần "Xem tất cả" kéo thẻ dài ra).
 */
export function ConnectionEventsPanel({ events }: { events: ConnectionEvent[] }) {
  const tz = useArchiveTimeZone();
  const { t, lang } = useOverviewT();
  const visible = visibleConnectionEvents(events);
  return (
    <SectionCard icon={IconSignal} title={t("eventsTitle")} subtitle={t("eventsSub")} fill>
      {visible.length === 0 ? (
        <EmptyState text={t("noEvents")} />
      ) : (
        <ul className="divide-y divide-line">
          {visible.map((e, i) => {
            const info = eventKindInfo(e.kind, lang);
            const detail = shortEventDetail(e.detail, lang);
            return (
              <li key={`${e.at}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-[13px]">
                <span className="shrink-0 whitespace-nowrap tabular-nums text-ink-soft">{formatDateTime(e.at, tz)}</span>
                <Badge tone={info.tone}>{info.label}</Badge>
                {e.code !== null && <span className="text-ink-soft">{t("code", { code: e.code })}</span>}
                {detail && <span className="min-w-0 break-words text-[12px] text-ink-soft">{detail}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
