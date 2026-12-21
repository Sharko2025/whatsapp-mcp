import { useCallback, useEffect, useRef, useState } from "react";
import type { SearchResult, ThreadListItem } from "../../archive-api-types";
import { api, errorText } from "../../dashboard-api-client";
import { useArchiveTimeZone, useDashboardShell } from "../../layout/dashboard-shell-context";
import { applyReadStateChange } from "../../shared/read-state-change";
import { useTabUnreadCount } from "../../shared/browser-tab-indicator";
import { useConfirmDialog } from "../../shared/confirm-dialog";
import { markAllThreadsRead, onReadStateChange, setThreadReadState } from "../../shared/thread-read-state";
import { IconArrowLeft, IconCheckDouble, IconInbox, IconSearch } from "../../shared/dashboard-icons";
import { EmptyState, ErrorNote, LoadingText } from "../../shared/ui-bits";
import { useDebouncedValue } from "../../shared/use-debounced-value";
import { useLoadMoreWhenVisible } from "../../shared/use-load-more-when-visible";
import { useThreadsT } from "../../i18n/threads.catalog";
import { useDraftTexts } from "./composer-draft-store";
import { ThreadListRow } from "./thread-list-row";
import { recentThreadOf, recentThreadOfHit, rememberRecentThread, type RecentThread } from "./recent-search-threads";
import { ThreadSearchResults, useSearchTabs, type SearchTab } from "./thread-search-results";
import { setThreadPinned, useOnThreadsChanged } from "./thread-pin-actions";
import { useThreadListLiveRefresh } from "./use-thread-list-live-refresh";

const PAGE_SIZE = 50;

/**
 * Cột danh sách hội thoại. Ô tìm kiếm nằm ngay trên đầu: bấm vào là sang chế độ tìm
 * (nút "Đóng"; chưa gõ thì "Tìm gần đây" + "Lọc tin nhắn", gõ rồi thì các tab Tất cả / Liên hệ / Tin
 * nhắn / File), không có trang tìm kiếm riêng. Tìm trong MỘT hội thoại nằm ở bảng bên phải khung chat.
 */
export function ThreadListPanel({
  selectedId,
  resetKey = null,
  onSelect,
  onOpenMessage,
}: {
  selectedId?: string;
  /** Đổi giá trị (bấm icon Hội thoại ở thanh bên) thì về danh sách chính: thoát tìm kiếm, cuộn lên đầu */
  resetKey?: string | null;
  onSelect: (threadId: string) => void;
  /** Mở hội thoại và nhảy tới một tin (bấm kết quả tìm) */
  onOpenMessage: (threadId: string, messageId: number) => void;
}) {
  const tz = useArchiveTimeZone();
  const { t: tt, tp, fmt, lang } = useThreadsT();
  const searchTabs = useSearchTabs();
  const { session } = useDashboardShell();
  const drafts = useDraftTexts(session?.account?.id ?? "");
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [tab, setTab] = useState<SearchTab>("all");
  const searching = searchOpen;
  const debounced = useDebouncedValue(query.trim(), 300);
  const [threads, setThreads] = useState<ThreadListItem[]>([]);
  const [total, setTotal] = useState(0);
  // Mục "Đã lưu trữ" (như WhatsApp): hội thoại lưu trữ trên điện thoại không nằm ở danh sách chính
  const [showArchived, setShowArchived] = useState(false);
  const [archivedCount, setArchivedCount] = useState(0);
  const archived = showArchived ? "only" : "exclude";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Chỉ nhận kết quả của lần hỏi mới nhất - gõ nhanh thì kết quả cũ về sau không được đè
  const seq = useRef(0);

  const load = useCallback(
    async (offset: number) => {
      const my = ++seq.current;
      setLoading(true);
      setError(null);
      try {
        const r = await api.threads({ query: debounced, archived, limit: PAGE_SIZE, offset });
        if (my !== seq.current) return;
        setThreads((cur) => (offset === 0 ? r.threads : [...cur, ...r.threads.filter((t) => !cur.some((c) => c.threadId === t.threadId))]));
        setTotal(r.total);
        setArchivedCount(r.archivedCount);
      } catch (err) {
        if (my === seq.current) setError(errorText(err));
      } finally {
        if (my === seq.current) setLoading(false);
      }
    },
    // lang: đổi ngôn ngữ thì tải lại, để dòng xem trước do server dựng (cuộc gọi, thông báo nhóm) đổi theo
    [debounced, archived, lang],
  );

  useEffect(() => {
    void load(0);
  }, [load]);

  // Ghim / bỏ ghim (ở dòng này hay ở bảng thông tin) thì tải lại thứ tự từ đầu
  const reload = useCallback(() => void load(0), [load]);
  useOnThreadsChanged(reload);

  // Tin mới tới (SSE): tải lại lặng lẽ phần đầu danh sách (đang tìm kiếm thì thôi)
  useThreadListLiveRefresh({
    query: debounced,
    archived,
    shown: threads.length,
    paused: searching,
    seq,
    apply: (r) => {
      setThreads(r.threads);
      setTotal(r.total);
      setArchivedCount(r.archivedCount);
    },
  });
  // Vừa đổi đã đọc / chưa đọc (mở hội thoại, menu ⋯, tất cả đã đọc): áp ngay, không chờ lần tải lại
  useEffect(() => onReadStateChange((c) => setThreads((cur) => applyReadStateChange(cur, c))), []);
  const closeSearch = () => {
    setQuery("");
    setSearchOpen(false);
    setTab("all");
  };
  // Mở từ kết quả tìm: nhớ vào "Tìm gần đây"
  const openFromSearch = (r: RecentThread) => {
    rememberRecentThread(recentThreadOf(r));
    onSelect(r.threadId);
  };
  const openMessage = (m: SearchResult) => {
    rememberRecentThread(recentThreadOfHit(m));
    onOpenMessage(m.threadId, m.id);
  };
  const scrollRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  useLoadMoreWhenVisible({
    sentinel: moreRef,
    root: scrollRef,
    enabled: !searching && !error && threads.length > 0 && threads.length < total,
    busy: loading,
    onLoadMore: () => void load(threads.length),
  });
  useEffect(() => {
    if (!resetKey) return;
    setQuery("");
    setSearchOpen(false);
    setTab("all");
    setShowArchived(false);
    scrollRef.current?.scrollTo({ top: 0 });
  }, [resetKey]);
  const openArchived = (on: boolean) => {
    setShowArchived(on);
    scrollRef.current?.scrollTo({ top: 0 });
  };
  const togglePin = (t: ThreadListItem) => {
    setThreadPinned(t.threadId, !t.pinned).catch((err: unknown) => setError(errorText(err)));
  };
  const readState = (t: ThreadListItem, kind: "read" | "unread") => {
    setThreadReadState(t.threadId, kind).catch((err: unknown) => setError(errorText(err)));
  };
  // "Đánh dấu tất cả đã đọc": chỉ hiện khi đang có hội thoại chưa đọc; hỏi lại một lần vì số chưa đọc mất là không lấy lại được
  const unreadThreads = useTabUnreadCount();
  const { confirm, confirmDialog } = useConfirmDialog();
  const readAll = async () => {
    const ok = await confirm({
      title: tp("markAllReadTitle", unreadThreads),
      message: session?.account?.readOnly ? tt("markAllReadReadOnly") : tt("markAllReadSynced"),
      confirmLabel: tt("markReadConfirm"),
      tone: "normal",
    });
    if (ok) await markAllThreadsRead().catch((err: unknown) => setError(errorText(err)));
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-surface">
      {/* Tiêu đề kèm tổng số hội thoại (người dùng muốn luôn thấy), ô tìm kiếm nền xám liền */}
      <div className="border-b border-line px-4 pt-3">
        {/* Logo Pebsteel bản gốc (không cắt, không đổi màu): viewBox đã gồm vùng trống quanh logo nên chỉ đặt chiều cao,
            lùi trái 13px để phần chữ thẳng hàng với lề 16px. Chế độ tối dùng bản trắng. */}
        <div className="-mt-1 mb-1">
          <img src="/brand/pebsteel-logo-fullcolor.svg" alt="Pebsteel" className="block dark:hidden" style={{ height: 64, width: "auto", marginLeft: -13 }} />
          <img src="/brand/pebsteel-logo-white.svg" alt="Pebsteel" className="hidden dark:block" style={{ height: 64, width: "auto", marginLeft: -13 }} />
        </div>
        {!searching && (
          <div className="mb-2.5 flex items-center gap-2">
            {showArchived && (
              <button
                type="button"
                onClick={() => openArchived(false)}
                title={tt("backToConversations")}
                aria-label={tt("backToConversations")}
                className="-my-1 -ml-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-tile"
              >
                <IconArrowLeft size={18} />
              </button>
            )}
            <h1 className="min-w-0 flex-1 text-[16px] font-bold text-ink">
              {showArchived ? tt("archived") : tt("conversations")} <span className="text-[13px] text-ink-soft">({fmt.number(total)})</span>
            </h1>
            {!showArchived && unreadThreads > 0 && (
              <button
                type="button"
                onClick={() => void readAll()}
                title={tt("markAllRead")}
                aria-label={tt("markAllRead")}
                className="-my-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-brand-500 hover:bg-brand-50 dark:hover:bg-brand-500/15"
              >
                <IconCheckDouble size={20} />
              </button>
            )}
          </div>
        )}
        <div className={`flex items-center gap-2 ${searching && query.trim() !== "" ? "" : "pb-3"}`}>
          <div className="relative min-w-0 flex-1">
            <IconSearch size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={(e) => e.key === "Escape" && closeSearch()}
              placeholder={tt("search")}
              aria-label={tt("search")}
              className="h-[34px] w-full rounded-md border border-transparent bg-tile pl-9 pr-3 text-[15px] text-ink outline-none placeholder:text-ink-soft focus:border-brand-500 focus:bg-surface"
            />
          </div>
          {searching && (
            <button type="button" onClick={closeSearch} className="shrink-0 rounded-md px-2 py-1.5 text-[14px] font-bold text-ink hover:bg-tile">
              {tt("closeSearch")}
            </button>
          )}
        </div>
        {searching && query.trim() !== "" && (
          <div className="mt-2 flex gap-4">
            {searchTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`border-b-2 pb-2 text-[14px] ${
                  tab === t.id ? "border-brand-500 font-bold text-brand-500" : "border-transparent text-ink-soft hover:text-ink"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div ref={scrollRef} className="scrollbar-stable min-h-0 flex-1 overflow-y-auto">
        {searching ? (
          <ThreadSearchResults
            query={debounced}
            tab={tab}
            onTab={setTab}
            contacts={debounced ? threads : []}
            timeZone={tz}
            onOpenThread={openFromSearch}
            onOpenMessage={openMessage}
          />
        ) : (
          <>
        {error && (
          <div className="p-3">
            <ErrorNote message={error} onRetry={() => void load(threads.length)} />
          </div>
        )}
        {!loading && !error && threads.length === 0 && (
          <EmptyState text={debounced ? tt("noMatchingConversations") : showArchived ? tt("noArchivedConversations") : tt("emptyArchive")} />
        )}
        {!showArchived && archivedCount > 0 && (
          <button
            type="button"
            onClick={() => openArchived(true)}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-tile"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center text-brand-500">
              <IconInbox size={22} />
            </span>
            <span className="min-w-0 flex-1 text-[15px] font-bold text-ink">{tt("archived")}</span>
            <span className="text-[13px] text-ink-soft">{fmt.number(archivedCount)}</span>
          </button>
        )}
        <ul>
          {threads.map((t) => (
            <li key={t.threadId}>
              <ThreadListRow
                t={t}
                active={t.threadId === selectedId}
                timeZone={tz}
                onSelect={onSelect}
                onTogglePin={togglePin}
                onReadState={readState}
                draft={drafts[t.threadId]?.text ?? null}
              />
            </li>
          ))}
        </ul>
        {/* Cuộn gần tới đáy là tự tải trang tiếp */}
        <div ref={moreRef} aria-hidden="true" className="h-px" />
        {loading && <LoadingText />}
          </>
        )}
      </div>
      {confirmDialog}
    </div>
  );
}
