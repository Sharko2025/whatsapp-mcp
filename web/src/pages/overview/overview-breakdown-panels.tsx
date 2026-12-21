import { Link, useNavigate } from "react-router-dom";
import type { OverviewResponse, TopThread } from "../../archive-api-types";
import { IconChat, IconInbox } from "../../shared/dashboard-icons";
import { IconDatabase } from "../../shared/action-and-media-icons";
import { mediaStatusLabel, outboxStatusLabel, sourceLabel } from "../../shared/archive-status-labels";
import { formatFileSize } from "../../shared/format-file-size";
import { ThreadKindBadge, threadDisplayName } from "../../shared/thread-kind-badge";
import { EmptyState, SectionCard } from "../../shared/ui-bits";
import { useOverviewT } from "../../i18n/overview.catalog";

export function TopThreadsPanel({ threads, days }: { threads: TopThread[]; days: number }) {
  const navigate = useNavigate();
  const { t, fmt, lang } = useOverviewT();
  return (
    <SectionCard icon={IconChat} title={t("topThreads")} subtitle={t("topThreadsSub", { days })} fill>
      {threads.length === 0 ? (
        <EmptyState text={t("noMessagesInRange")} />
      ) : (
        <ul className="-mx-2">
          {threads.map((t, i) => (
            <li key={t.threadId}>
              <button
                type="button"
                onClick={() => navigate(`/threads/${encodeURIComponent(t.threadId)}`)}
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-tile"
              >
                <span className="w-5 shrink-0 text-right text-[12px] tabular-nums text-ink-soft">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-ink">{threadDisplayName(t.name, lang)}</span>
                <ThreadKindBadge threadType={t.threadType} />
                <span className="w-16 shrink-0 text-right text-[13px] tabular-nums text-ink-soft">
                  {fmt.number(t.messages)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

/** Danh sách "nhãn - số" cho các Record đếm theo trạng thái/nguồn */
function CountRows({ counts, label }: { counts: Record<string, number>; label: (key: string) => string }) {
  const { t, fmt } = useOverviewT();
  const entries = Object.entries(counts).filter(([, n]) => n > 0);
  if (entries.length === 0) return <p className="text-[13px] text-ink-soft/70">{t("none")}</p>;
  return (
    <ul className="space-y-1">
      {entries.map(([key, n]) => (
        <li key={key} className="flex items-center justify-between gap-3 text-[13px]">
          <span className="text-ink-soft">{label(key)}</span>
          <span className="font-bold tabular-nums text-ink">{fmt.number(n)}</span>
        </li>
      ))}
    </ul>
  );
}

export function StorageBreakdownPanel({ data }: { data: OverviewResponse }) {
  const { t, lang } = useOverviewT();
  return (
    <SectionCard icon={IconDatabase} title={t("storageTitle")} subtitle={t("storageSub")}>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <div className="mb-2 text-[12px] font-bold uppercase tracking-wider text-ink-soft/70">{t("bySource")}</div>
          <CountRows counts={data.bySource} label={(k) => sourceLabel(k, lang)} />
        </div>
        <div>
          <div className="mb-2 text-[12px] font-bold uppercase tracking-wider text-ink-soft/70">
            {/* Đếm theo trạng thái, gồm cả sticker - thẻ "File đã tải về máy" ở trên thì không tính sticker (như Quản lý dữ liệu) */}
            {t("attachments", { size: formatFileSize(data.mediaBytes, lang) })}
          </div>
          <CountRows counts={data.media} label={(k) => mediaStatusLabel(k, lang)} />
        </div>
      </div>
    </SectionCard>
  );
}

export function OutboxCountsPanel({ counts }: { counts: Record<string, number> }) {
  const { t, lang } = useOverviewT();
  return (
    <SectionCard
      icon={IconInbox}
      title={t("outboxTitle")}
      subtitle={t("outboxSub")}
      aside={
        <Link to="/outbox" className="text-[13px] font-bold text-brand-600 hover:underline">
          {t("openOutbox")}
        </Link>
      }
    >
      <CountRows counts={counts} label={(k) => outboxStatusLabel(k, lang)} />
    </SectionCard>
  );
}
