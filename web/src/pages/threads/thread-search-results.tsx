import type { ReactNode } from "react";
import type { SearchResult, ThreadListItem } from "../../archive-api-types";
import type { Lang } from "../../../../src/shared/i18n/lang";
import { txFor } from "../../i18n/cached-translator";
import { searchCatalog, useSearchT } from "../../i18n/search.catalog";
import { EmptyState, ErrorNote, LoadingText } from "../../shared/ui-bits";
import type { RecentThread } from "./recent-search-threads";
import { ContactHitRow, FileHitRow, MessageHitRow, WideButton } from "./search-hit-rows";
import { SearchStartPanel } from "./search-start-panel";
import { usePagedMessageSearch } from "./use-paged-message-search";

export type SearchTab = "all" | "contacts" | "messages" | "files";
const TAB_KEY = { all: "tabAll", contacts: "tabContacts", messages: "tabMessages", files: "tabFiles" } as const;
const TAB_IDS: SearchTab[] = ["all", "contacts", "messages", "files"];

/** Nhãn tab kết quả tìm theo ngôn ngữ: Tất cả / Liên hệ / Tin nhắn / File (All / Contacts / Messages / Files) */
export function searchTabs(lang: Lang): Array<{ id: SearchTab; label: string }> {
  const { t } = txFor(searchCatalog, lang);
  return TAB_IDS.map((id) => ({ id, label: t(TAB_KEY[id]) }));
}
/** Các tab theo ngôn ngữ đang chọn (cho component) */
export const useSearchTabs = () => searchTabs(useSearchT().lang);
/** Bản tiếng Việt cố định, giữ cho chỗ gọi cũ; chỗ mới dùng useSearchTabs() / searchTabs(lang) */
export const SEARCH_TABS = searchTabs("vi");

/** Tab "Tất cả" xem gọn mỗi mục vài dòng, đếm tới 20 ("20+"); tab riêng thì tải từng trang */
const PREVIEW = 3;
const ALL_PAGE = 20;
const TAB_PAGE = 30;

/**
 * Kết quả tìm chung ngay trong cột danh sách. Chưa gõ gì: "Tìm gần đây" + "Lọc tin nhắn".
 * Gõ rồi: Liên hệ (hội thoại khớp tên), Tin nhắn (khớp nội dung, không dấu), File (khớp tên file); bấm
 * một tin hay file là mở hội thoại và nhảy tới đúng tin đó.
 */
export function ThreadSearchResults({
  query,
  tab,
  onTab,
  contacts,
  timeZone,
  onOpenThread,
  onOpenMessage,
}: {
  query: string;
  tab: SearchTab;
  onTab: (t: SearchTab) => void;
  contacts: ThreadListItem[];
  timeZone: string;
  onOpenThread: (t: RecentThread) => void;
  onOpenMessage: (m: SearchResult) => void;
}) {
  const all = tab === "all";
  const messages = usePagedMessageSearch(query && (all || tab === "messages") ? { q: query, files: "exclude" } : null, all ? ALL_PAGE : TAB_PAGE);
  const files = usePagedMessageSearch(query && (all || tab === "files") ? { q: query, files: "only" } : null, all ? ALL_PAGE : TAB_PAGE);
  const { t } = useSearchT();

  if (!query) return <SearchStartPanel timeZone={timeZone} onOpenThread={onOpenThread} onOpenMessage={onOpenMessage} />;

  const take = <T,>(list: T[]) => (all ? list.slice(0, PREVIEW) : list);
  const count = (n: number, more: boolean) => `${n}${more ? "+" : ""}`;
  const section = (title: string, rows: ReactNode, footer: ReactNode) => (
    <section className="border-b border-line">
      <h4 className="px-4 pb-1 pt-3 text-[14.5px] font-bold text-ink">{title}</h4>
      <ul>{rows}</ul>
      {footer}
    </section>
  );
  const footer = (id: SearchTab, label: string, list: typeof messages) =>
    all
      ? (list.items?.length ?? 0) > PREVIEW && <WideButton label={label} onClick={() => onTab(id)} />
      : list.hasMore && <WideButton label={t("seeMore")} onClick={list.loadMore} busy={list.loadingMore} />;

  const showContacts = (all || tab === "contacts") && contacts.length > 0;
  const loading = (all || tab !== "contacts") && (messages.items === null || files.items === null) && !messages.error && !files.error;
  const nothing =
    !loading &&
    (!(all || tab === "contacts") || contacts.length === 0) &&
    (!(all || tab === "messages") || messages.items?.length === 0) &&
    (!(all || tab === "files") || files.items?.length === 0);

  return (
    <div>
      {showContacts &&
        section(
          t("sectionContacts", { n: String(contacts.length) }),
          take(contacts).map((t) => <ContactHitRow key={t.threadId} t={t} query={query} onClick={() => onOpenThread(t)} />),
          all && contacts.length > PREVIEW && <WideButton label={t("seeAllContacts")} onClick={() => onTab("contacts")} />,
        )}
      {(messages.error || files.error) && <div className="p-3"><ErrorNote message={(messages.error ?? files.error)!} /></div>}
      {loading && <LoadingText text={t("searching")} />}
      {(all || tab === "messages") && !!messages.items?.length &&
        section(
          t("sectionMessages", { n: count(messages.items.length, messages.hasMore) }),
          take(messages.items).map((m) => <MessageHitRow key={m.id} m={m} query={query} timeZone={timeZone} onClick={() => onOpenMessage(m)} />),
          footer("messages", t("seeAllMessages"), messages),
        )}
      {(all || tab === "files") && !!files.items?.length &&
        section(
          t("sectionFiles", { n: count(files.items.length, files.hasMore) }),
          take(files.items).map((m) => <FileHitRow key={m.id} m={m} query={query} timeZone={timeZone} onClick={() => onOpenMessage(m)} />),
          footer("files", t("seeAllFiles"), files),
        )}
      {nothing && <EmptyState text={t("noResults")} />}
    </div>
  );
}
