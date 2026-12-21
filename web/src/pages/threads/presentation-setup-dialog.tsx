import { useEffect, useMemo, useState } from "react";
import type { ThreadListItem } from "../../archive-api-types";
import { usePresentationMode } from "../../layout/presentation-mode-context";
import { useChotNen } from "../../shared/backdrop-close-guard";
import { IconClose, IconSearch } from "../../shared/dashboard-icons";
import { MAX_PRESENTATION_THREADS } from "../../shared/presentation-mode-state";
import { useThreadsT } from "../../i18n/threads.catalog";
import { useSharedT } from "../../i18n/shared.catalog";
import { ForwardTargetList } from "./forward-target-list";
import { useForwardTargetList, type ForwardTab } from "./use-forward-target-list";

type SetupTab = ForwardTab | "chosen";

/** Mở hộp chọn hội thoại trình chiếu khi bấm nút ở thanh bên (đặt một lần trong khung dashboard) */
export function PresentationSetupHost() {
  return usePresentationMode().setupOpen ? <PresentationSetupDialog /> : null;
}

/**
 * Hộp chọn hội thoại cho chế độ trình chiếu: tích từng hội thoại (tab Gần đây / Nhóm / Bạn bè, ô tìm - dùng chung danh sách
 * với hộp Chia sẻ). Tab "Đã chọn" xem lại danh sách.
 * Mỗi lần mở là chọn từ đầu (thoát trình chiếu thì quên danh sách). Hộp này hiện mọi hội thoại nên phải chọn xong rồi mới
 * chia sẻ màn hình.
 */
function PresentationSetupDialog() {
  const p = usePresentationMode();
  const [tab, setTab] = useState<SetupTab>("recent");
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string[]>(p.threadIds);
  const [error, setError] = useState(false);
  const list = useForwardTargetList(tab === "chosen" ? "recent" : tab, query, tab === "chosen" ? chosen : null);
  const nen = useChotNen(p.closeSetup);
  const { t, tp } = useThreadsT();
  const shared = useSharedT();
  const chosenSet = useMemo(() => new Set(chosen), [chosen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && p.closeSetup();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [p.closeSetup]);

  const update = (next: (cur: string[]) => string[]) => {
    setChosen((cur) => next(cur).slice(0, MAX_PRESENTATION_THREADS));
    setError(false);
  };
  const toggle = (t: ThreadListItem) => update((cur) => (cur.includes(t.threadId) ? cur.filter((id) => id !== t.threadId) : [...cur, t.threadId]));
  const tabs: Array<[SetupTab, string]> = [
    ["recent", t("tabRecent")],
    ["group", t("tabGroups")],
    ["friend", t("tabContacts")],
    ["chosen", t("tabChosen", { count: chosen.length })],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-2 backdrop-blur-[2px] sm:p-4" {...nen} role="dialog" aria-modal="true" aria-label={t("presentationMode")}>
      <div className="flex max-h-[92dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex items-center border-b border-line px-5 py-3">
          <h2 className="text-[17px] font-bold text-ink">{t("presentationMode")}</h2>
          <button type="button" onClick={p.closeSetup} aria-label={shared.t("close")} className="ml-auto rounded-full p-1.5 text-ink-soft hover:bg-tile">
            <IconClose size={20} />
          </button>
        </div>

        <div className="space-y-3 px-5 pt-3">
          <p className="text-[13.5px] leading-relaxed text-ink-soft">
            {t("presentationIntro")}
          </p>
          <label className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 focus-within:border-brand-500">
            <IconSearch size={17} className="text-ink-soft" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("searchConversations")} className="w-full bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-soft" />
          </label>
          <div role="tablist" className="flex gap-5 border-b border-line text-[14px]">
            {tabs.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`-mb-px border-b-2 py-2 ${tab === key ? "border-brand-500 font-bold text-brand-600 dark:text-brand-500" : "border-transparent text-ink-soft hover:text-ink"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex min-h-[200px] flex-1 overflow-hidden px-3 sm:h-[38dvh] sm:flex-none">
          <ForwardTargetList list={list} isChosen={(id) => chosenSet.has(id)} full={chosen.length >= MAX_PRESENTATION_THREADS} onToggle={toggle} />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">
          <span className="mr-auto text-[13px] text-ink-soft">
            {error ? <span className="font-bold text-ink">{t("chooseAtLeastOne")}</span> : tp("chosenCount", chosen.length)}
            {chosen.length > 0 && (
              <button type="button" onClick={() => update(() => [])} className="ml-2 text-brand-600 hover:underline dark:text-brand-500">
                {t("clearAll")}
              </button>
            )}
          </span>
          <button type="button" onClick={p.closeSetup} className="rounded-lg bg-tile px-5 py-2 text-[15px] font-bold text-ink hover:bg-line">
            {shared.t("cancel")}
          </button>
          <button
            type="button"
            onClick={() => (chosen.length > 0 ? p.start(chosen) : setError(true))}
            className="rounded-lg bg-brand-500 px-5 py-2 text-[15px] font-bold text-white dark:text-[#2D2926] hover:bg-brand-600"
          >
            {t("startPresenting")}
          </button>
        </div>
      </div>
    </div>
  );
}
