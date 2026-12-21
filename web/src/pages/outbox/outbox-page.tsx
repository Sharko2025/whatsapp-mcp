import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { OutboxItem, OutboxListResponse } from "../../archive-api-types";
import { api, errorText } from "../../dashboard-api-client";
import { useArchiveTimeZone } from "../../layout/dashboard-shell-context";
import { IconRefresh } from "../../shared/action-and-media-icons";
import { useConfirmDialog, type ConfirmOptions } from "../../shared/confirm-dialog";
import { IconInbox } from "../../shared/dashboard-icons";
import { KillSwitchBanner } from "../../shared/kill-switch-banner";
import { formatDateTime } from "../../shared/format-archive-time";
import { EmptyState, ErrorNote, LoadingText } from "../../shared/ui-bits";
import { useOutboxT } from "../../i18n/outbox.catalog";
import { OutboxItemRow } from "./outbox-item-row";
import { groupByDay, OUTBOX_TABS, tabCount } from "./outbox-list-display";

const LIMIT = 100;
const REFRESH_MS = 10_000;

/**
 * Hàng đợi gửi: một cột giữa (tối đa 760px, màn rộng mấy cũng không giãn), tab gạch chân (Nháp / Lỗi có số
 * đếm), tin xếp mới nhất trước và chia theo ngày. Tự hỏi lại mỗi 10 giây.
 */
export function OutboxPage() {
  const tz = useArchiveTimeZone();
  const { t, tp, lang } = useOutboxT();
  const [params, setParams] = useSearchParams();
  const tab = OUTBOX_TABS.find((t) => t.key === params.get("tab")) ?? OUTBOX_TABS[0]!;
  const [items, setItems] = useState<OutboxItem[] | null>(null);
  const [counts, setCounts] = useState<OutboxListResponse["counts"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [now, setNow] = useState(() => new Date());
  const { confirm, confirmDialog } = useConfirmDialog();
  const seq = useRef(0);

  const load = useCallback(async () => {
    const my = ++seq.current;
    try {
      const res = await api.outboxList(tab.statuses, LIMIT);
      if (my !== seq.current) return;
      setItems(res.items);
      setCounts(res.counts);
      setNow(new Date());
      setError(null);
    } catch (err) {
      if (my === seq.current) setError(errorText(err));
    }
  }, [tab]);

  // Đổi tab: xóa danh sách cũ để không thấy mục của tab trước trong tích tắc
  useEffect(() => {
    setItems(null);
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  async function act(item: OutboxItem, action: "approve" | "cancel" | "recall" | "send-now") {
    const name = item.threadName?.trim() || item.threadId;
    const files = item.files.length > 0 ? tp("withFiles", item.files.length) : "";
    const at = item.notBefore ? formatDateTime(item.notBefore, tz) : "";
    const options: Record<typeof action, ConfirmOptions> = {
      approve: { title: t("approveTitle"), message: t("approveMessage", { name }), confirmLabel: t("approve"), tone: "normal" },
      "send-now": { title: t("sendNowTitle"), message: t("sendNowMessage", { name, files, at }), confirmLabel: t("sendNow"), tone: "normal" },
      recall: { title: t("recallTitle"), message: t("recallMessage", { name }), confirmLabel: t("recallConfirm") },
      cancel: { title: t("cancelTitle"), message: t("cancelMessage", { name }), confirmLabel: t("cancelConfirm") },
    };
    const ok = await confirm(options[action]);
    if (!ok) return;
    setBusyId(item.id);
    try {
      const call = { approve: api.outboxApprove, recall: api.outboxRecall, cancel: api.outboxCancel, "send-now": api.outboxSendNow }[action];
      await call(item.id);
      await load();
      // Daemon thu hồi / gửi trong vài giây: hỏi lại sớm thay vì chờ nhịp tự cập nhật
      if (action === "recall" || action === "send-now") setTimeout(() => void load(), 3_000);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-[760px] space-y-4">
      <KillSwitchBanner />
      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <header className="flex items-center gap-2.5 px-4 pt-4">
          <IconInbox size={22} className="text-brand-500" />
          <div className="min-w-0 flex-1">
            <h1 className="text-[17px] font-bold text-ink">{t("pageTitle")}</h1>
            <p className="text-[12.5px] text-ink-soft">{t("pageSubtitle")}</p>
          </div>
          <button type="button" onClick={() => void load()} title={t("refresh")} aria-label={t("refresh")} className="rounded-full p-2 text-ink-soft hover:bg-tile hover:text-ink">
            <IconRefresh size={18} />
          </button>
        </header>

        <div role="tablist" className="mt-2 flex gap-5 overflow-x-auto px-4 text-[14px]">
          {OUTBOX_TABS.map((tab_) => {
            const active = tab_.key === tab.key;
            const n = tabCount(tab_, counts);
            return (
              <button
                key={tab_.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setParams(tab_.key === OUTBOX_TABS[0]!.key ? {} : { tab: tab_.key })}
                className={`flex shrink-0 items-center gap-1.5 border-b-2 py-2 ${active ? "border-brand-500 font-bold text-ink" : "border-transparent text-ink-soft hover:text-ink"}`}
              >
                {t(tab_.labelKey)}
                {n > 0 && (
                  <span className={`rounded-full px-1.5 text-[11.5px] font-bold ${tab_.key === "failed" ? "bg-ink text-surface" : "bg-brand-100 text-ink"}`}>{n}</span>
                )}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="border-t border-line p-4">
            <ErrorNote message={error} onRetry={() => void load()} />
          </div>
        )}
        {items === null && !error && (
          <div className="border-t border-line p-4">
            <LoadingText />
          </div>
        )}
        {items?.length === 0 && (
          <div className="border-t border-line p-4">
            <EmptyState text={tab.statuses.length > 0 ? t("emptyTab", { tab: t(tab.labelKey) }) : t("emptyAll")} />
          </div>
        )}
        {items &&
          groupByDay(items, tz, lang, now).map((g) => (
            <div key={g.key}>
              <h2 className="border-t border-line bg-tile/40 px-4 py-1.5 text-[12.5px] text-ink-soft">{g.label}</h2>
              <ul>
                {g.items.map((it) => (
                  <OutboxItemRow
                    key={it.id}
                    item={it}
                    timeZone={tz}
                    now={now}
                    busy={busyId === it.id}
                    onApprove={() => void act(it, "approve")}
                    onCancel={() => void act(it, "cancel")}
                    onRecall={() => void act(it, "recall")}
                    onSendNow={() => void act(it, "send-now")}
                  />
                ))}
              </ul>
            </div>
          ))}
        {items && items.length >= LIMIT && <p className="border-t border-line px-4 py-3 text-center text-[12px] text-ink-soft">{t("onlyLatest", { limit: LIMIT })}</p>}
      </section>
      {confirmDialog}
    </div>
  );
}
