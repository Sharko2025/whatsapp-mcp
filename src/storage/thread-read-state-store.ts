import type { DatabaseSync } from "node:sqlite";
import { inTransaction } from "../shared/db-transaction.js";
import { NOT_CONVERSATION_SQL } from "./unreplied-thread-queries.js";

/**
 * Tin chưa đọc trên dashboard (số đỏ), lưu trong kho (`threads.last_read_at`, `threads.marked_unread_at`).
 * Đánh dấu đã đọc còn ghi yêu cầu báo "đã xem" (`seen_requested_at`): daemon báo về WhatsApp để số trên điện thoại mất
 * theo (`seen-sync-store.ts`), số đã tắt đồng bộ đã đọc hay Chỉ đọc thì bỏ. Chiều ngược lại: đọc trên điện thoại (hay
 * thiết bị khác) thì WhatsApp báo về và mốc đã đọc tiến theo; đợt lịch sử lúc liên kết mang sẵn số chưa đọc của từng
 * hội thoại (`whatsapp-chat-state-store.ts`).
 *
 * Tin chưa đọc = tin của người khác, gửi SAU mốc đã đọc VÀ sau lần cuối mình nhắn trong hội thoại (mình trả lời, kể cả từ
 * điện thoại, là đã đọc). Không đếm thông báo nhóm / thẻ tin / thiệp (cùng bộ lọc với "chưa trả lời") và tin nhập từ
 * file / chạy lại nhật ký. Tin lấy về khi liên kết (đợt lịch sử) chỉ đếm khi WhatsApp đã báo trạng thái của hội thoại
 * (mốc đã đọc đặt từ số chưa đọc WhatsApp gửi); hội thoại WhatsApp không nhắc tới (thường là hội thoại cũ) coi là đã đọc. So theo giờ gửi chứ không theo thứ tự vào kho. Hội thoại đã lưu trữ không tính vào số trên
 * tab trình duyệt (như WhatsApp).
 *
 * Tự đánh dấu chưa đọc (menu ⋯ / chuột phải): chấm đỏ không số. Mất khi đánh dấu đã đọc (mở hội thoại, menu, "tất cả đã
 * đọc") hoặc khi mình nhắn trong hội thoại SAU lúc đánh dấu.
 */

/** Đếm tối đa chừng này: dashboard chỉ cần "5+" (danh sách) và "có / không" (tab) */
export const UNREAD_COUNT_CAP = 99;

export type ThreadReadState = { unreadCount: number; markedUnread: boolean };

const UNREAD_SQL = `SELECT COUNT(*) AS n FROM (
    SELECT 1 FROM messages m
    WHERE m.thread_id = :threadId AND m.thread_type = :threadType AND m.is_self = 0
      AND m.sent_at > :since
      AND (m.source = 'live' OR (m.source = 'history_sync' AND :historyCounts = 1))
      AND m.msg_type NOT IN (${NOT_CONVERSATION_SQL})
      AND m.sent_at > COALESCE((
        SELECT s.sent_at FROM messages s
        WHERE s.thread_id = :threadId AND s.thread_type = :threadType AND s.is_self = 1 AND s.sent_at > :since
        ORDER BY s.sent_at DESC LIMIT 1), '')
    LIMIT ${UNREAD_COUNT_CAP})`;

/** Mình đã nhắn trong hội thoại sau lúc tự đánh dấu chưa đọc: chấm đỏ thôi hiện */
const SELF_AFTER_SQL = `SELECT 1 FROM messages
  WHERE thread_id = ? AND thread_type = ? AND is_self = 1 AND sent_at > ? LIMIT 1`;

type Marks = { last_read_at: string | null; marked_unread_at: string | null };

function marksOf(db: DatabaseSync, threadId: string, threadType: string): Marks {
  return (
    (db.prepare("SELECT last_read_at, marked_unread_at FROM threads WHERE thread_id = ? AND thread_type = ?").get(threadId, threadType) as
      | Marks
      | undefined) ?? { last_read_at: null, marked_unread_at: null }
  );
}

/** Số tin chưa đọc (tối đa UNREAD_COUNT_CAP) và có đang tự đánh dấu chưa đọc không */
export function threadReadState(db: DatabaseSync, threadId: string, threadType: string): ThreadReadState {
  const marks = marksOf(db, threadId, threadType);
  const since = marks.last_read_at ?? "";
  // Tin lịch sử chỉ chưa đọc khi WhatsApp đã báo trạng thái hội thoại (mốc đã đọc có giá trị, kể cả ''): hội thoại cũ WhatsApp
  // không gửi trạng thái là đã đọc trên điện thoại
  const historyCounts = marks.last_read_at !== null ? 1 : 0;
  const unreadCount = Number((db.prepare(UNREAD_SQL).get({ threadId, threadType, since, historyCounts }) as { n: number }).n);
  const markedUnread = marks.marked_unread_at !== null && !db.prepare(SELF_AFTER_SQL).get(threadId, threadType, marks.marked_unread_at);
  return { unreadCount, markedUnread };
}

/** Số tin chưa đọc của một hội thoại (tối đa UNREAD_COUNT_CAP) */
export function threadUnreadCount(db: DatabaseSync, threadId: string, threadType: string): number {
  return threadReadState(db, threadId, threadType).unreadCount;
}

const isUnread = (s: ThreadReadState) => s.unreadCount > 0 || s.markedUnread;

/** Hội thoại có thể đang chưa đọc: có tin mới hơn mốc đã đọc, hoặc đang tự đánh dấu chưa đọc */
function candidates(db: DatabaseSync): Array<{ thread_id: string; thread_type: string }> {
  return db
    .prepare("SELECT thread_id, thread_type FROM threads WHERE archived = 0 AND (last_message_at > COALESCE(last_read_at, '') OR marked_unread_at IS NOT NULL)")
    .all() as Array<{ thread_id: string; thread_type: string }>;
}

/** Số HỘI THOẠI chưa đọc (có tin chưa đọc hoặc tự đánh dấu) - hiện thành "(3)" trên tab trình duyệt */
export function unreadThreadCount(db: DatabaseSync): number {
  return candidates(db).filter((t) => isUnread(threadReadState(db, t.thread_id, t.thread_type))).length;
}

/**
 * Đánh dấu đã đọc tới tin mới nhất đang có (theo giờ gửi của tin, không theo giờ máy - lệch giờ máy không làm sót tin),
 * bỏ luôn dấu "chưa đọc" tự đánh, và ghi yêu cầu báo "đã xem" cho daemon. Mốc chỉ tiến, không lùi. Trả false nếu kho chưa
 * có hội thoại này.
 */
export function markThreadRead(db: DatabaseSync, threadId: string, nowIso: string): boolean {
  const r = db
    .prepare(
      `UPDATE threads SET marked_unread_at = NULL, seen_requested_at = :now, last_read_at = MAX(COALESCE(last_read_at, ''), COALESCE(
         (SELECT MAX(m.sent_at) FROM messages m WHERE m.thread_id = threads.thread_id AND m.thread_type = threads.thread_type),
         last_message_at, :now))
       WHERE thread_id = :threadId`,
    )
    .run({ threadId, now: nowIso });
  return Number(r.changes) > 0;
}

/** Tự đánh dấu chưa đọc (chấm đỏ không số). Trả false nếu kho chưa có hội thoại này */
export function markThreadUnread(db: DatabaseSync, threadId: string, nowIso: string): boolean {
  const r = db.prepare("UPDATE threads SET marked_unread_at = ? WHERE thread_id = ?").run(nowIso, threadId);
  return Number(r.changes) > 0;
}

/** "Đánh dấu tất cả đã đọc": trả số hội thoại vừa đánh dấu */
export function markAllThreadsRead(db: DatabaseSync, nowIso: string): number {
  const unread = candidates(db).filter((t) => isUnread(threadReadState(db, t.thread_id, t.thread_type)));
  inTransaction(db, () => {
    for (const t of unread) markThreadRead(db, t.thread_id, nowIso);
  });
  return unread.length;
}
