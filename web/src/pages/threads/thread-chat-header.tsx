import type { Lang } from "../../../../src/shared/i18n/lang";
import { useLang } from "../../../../src/shared/i18n/react";
import type { ThreadMessagesResponse } from "../../archive-api-types";
import { txFor } from "../../i18n/cached-translator";
import { threadsCatalog, useThreadsT } from "../../i18n/threads.catalog";
import { ContactAvatar } from "../../shared/contact-avatar";
import { IconArrowLeft, IconPanelRight, IconSearch, IconUser } from "../../shared/dashboard-icons";
import { MemberAvatarStack } from "../../shared/member-avatar-stack";
import type { ChatSidePanel } from "./use-chat-side-panel";
import { threadDisplayName } from "../../shared/thread-kind-badge";
import { BTN_ICON } from "../../shared/ui-bits";

type ChatThread = ThreadMessagesResponse["thread"];

/**
 * Dòng phụ dưới tên: "Nhóm · 25 thành viên" / "Bạn bè" / "Người lạ" (chưa kết bạn) / dòng của My
 * Documents, kèm số tin trong kho
 */
export function chatSubtitle(thread: ChatThread, lang: Lang): string {
  const { t, tp } = txFor(threadsCatalog, lang);
  const kind =
    thread.threadType === "group"
      ? thread.memberCount
        ? tp("subtitleGroupMembers", thread.memberCount)
        : t("subtitleGroup")
      : thread.isMyDocuments
        ? t("subtitleMyDocuments")
        : thread.isFriend
          ? t("subtitleContact")
          : t("subtitleStranger");
  return t("subtitle", { kind, stored: tp("storedMessages", thread.messageCount) });
}

export function ThreadAvatar({ thread, size = "lg" }: { thread: ChatThread; size?: "lg" | "xl" }) {
  const { lang } = useLang();
  return thread.threadType === "group" && !thread.avatarUrl && thread.memberAvatars.length > 0 ? (
    <MemberAvatarStack members={thread.memberAvatars} memberCount={thread.memberCount} seed={thread.threadId} />
  ) : (
    <ContactAvatar name={threadDisplayName(thread.name, lang)} seed={thread.threadId} url={thread.avatarUrl} size={size} />
  );
}

/** Đầu khung chat: avatar, tên to, dòng phụ; nút tìm, bật/tắt bảng thông tin (tin mới tự hiện qua SSE, không cần nút tải lại) */
export function ThreadChatHeader({
  threadId,
  thread,
  onBack,
  panel,
  onToggleInfo,
  onToggleSearch,
}: {
  threadId: string;
  thread: ChatThread | null;
  onBack: () => void;
  panel: ChatSidePanel;
  onToggleInfo: () => void;
  onToggleSearch: () => void;
}) {
  const { t, lang } = useThreadsT();
  const on = "bg-brand-50 text-brand-500 dark:bg-brand-500/15";
  // Nút bên phải: biểu tượng 22px, màu chữ chính (không xám nhạt)
  const btn = "inline-flex items-center justify-center rounded-md p-1.5 text-ink hover:bg-tile";
  return (
    <div className="flex h-[68px] shrink-0 items-center gap-3 border-b border-line bg-surface px-3 sm:px-4">
      <button type="button" onClick={onBack} aria-label={t("backToList")} className={`${BTN_ICON} lg:hidden`}>
        <IconArrowLeft size={18} />
      </button>
      {thread && <ThreadAvatar thread={thread} />}
      <div className="min-w-0 flex-1" title={threadId}>
        <h2 className="truncate text-[18px] font-bold leading-tight text-ink">{threadDisplayName(thread?.name, lang)}</h2>
        {thread && <ChatSubtitleLine thread={thread} />}
      </div>
      <button
        type="button"
        onClick={onToggleSearch}
        aria-pressed={panel === "search"}
        title={t("searchInChat")}
        aria-label={t("searchInChat")}
        className={`${btn} ${panel === "search" ? on : ""}`}
      >
        <IconSearch size={22} />
      </button>
      <button
        type="button"
        onClick={onToggleInfo}
        aria-pressed={panel === "info"}
        title={panel === "info" ? t("hideInfo") : t("showInfo")}
        aria-label={t("infoLabel")}
        className={`${btn} ${panel === "info" ? on : ""}`}
      >
        <IconPanelRight size={22} />
      </button>
    </div>
  );
}

/** Dòng phụ dưới tên: nhóm thì "[người] 25 thành viên" màu chữ chính, số tin trong kho màu phụ đứng sau */
function ChatSubtitleLine({ thread }: { thread: ChatThread }) {
  const { tp, lang } = useThreadsT();
  const stored = tp("storedMessages", thread.messageCount);
  if (thread.threadType !== "group" || !thread.memberCount) {
    return <div className="mt-0.5 truncate text-[14px] text-ink-soft">{chatSubtitle(thread, lang)}</div>;
  }
  return (
    <div className="mt-0.5 flex min-w-0 items-center gap-1 text-[14px]">
      <IconUser size={16} className="shrink-0 text-ink" />
      <span className="shrink-0 text-ink">{tp("members", thread.memberCount)}</span>
      <span className="truncate text-ink-soft">· {stored}</span>
    </div>
  );
}
