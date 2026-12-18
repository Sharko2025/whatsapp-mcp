import type { DatabaseSync } from "node:sqlite";
import { groupNoticeText } from "../archive/group-notice-text.js";
import type { GroupNotice } from "../archive/message-extras.js";
import type { TextStyleSpan } from "./message-text-styles.js";
import { getMeta } from "./thread-directory-store.js";

/**
 * Thông báo nhóm dựng LẠI lúc đọc từ `extras.notice` đã lưu, theo danh bạ hiện tại: lúc nhận sự kiện có thể chưa biết
 * tên thành viên, và tên trong danh bạ điện thoại đặt sau cũng phải hiện.
 */
export type NoticeAvatar = { userId: string | null; name: string | null; url: string | null };
/** Giữ kiểu cho dashboard dùng chung với zalo-mcp; WhatsApp không dùng (luôn null) */
export type NoticePoll = { pollId: string; action: string };
/** `avatars`: 0-4 avatar ghép trước câu; `people`: tổng số người câu nói tới */
export type DisplayedNotice = { text: string; textStyles: TextStyleSpan[]; avatars: NoticeAvatar[]; people: number; poll: NoticePoll | null };

const MAX_AVATARS = 4;

const boldSpan = (s: { start: number; end: number }): TextStyleSpan => ({
  ...s,
  bold: true,
  italic: false,
  underline: false,
  strike: false,
  color: null,
  size: null,
});

/** Chuẩn bị truy vấn danh bạ một lần, dùng cho cả loạt tin */
export function createNoticeRenderer(db: DatabaseSync): (notice: GroupNotice) => DisplayedNotice {
  let contact: ReturnType<DatabaseSync["prepare"]> | null = null;
  let selfUid: string | null | undefined;
  const lookup = (uid: string) => {
    contact ??= db.prepare("SELECT COALESCE(alias, display_name) AS name, avatar_url FROM contacts WHERE user_id = ?");
    return contact.get(uid) as { name: string | null; avatar_url: string | null } | undefined;
  };
  return (notice) => {
    if (selfUid === undefined) selfUid = getMeta(db, "self_uid");
    const n = groupNoticeText(notice, { selfUid, nameOf: (uid) => lookup(uid)?.name ?? null });
    const avatars = n.people.slice(0, MAX_AVATARS).map((userId) => {
      const who = lookup(userId);
      return { userId, name: who?.name ?? null, url: who?.avatar_url ?? null };
    });
    return { text: n.text, textStyles: n.bold.map(boldSpan), avatars, people: n.people.length, poll: null };
  };
}
