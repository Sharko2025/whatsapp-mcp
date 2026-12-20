import type { DatabaseSync } from "node:sqlite";
import { inTransaction } from "../shared/db-transaction.js";
import { bareJid, isGroupJid, isIgnoredJid, isLidJid, isPnJid, type JidResolver } from "../whatsapp/jid.js";
import type { WaChatState, WaKey } from "../whatsapp/whatsapp-port.js";
import { NOT_CONVERSATION_SQL } from "./unreplied-thread-queries.js";

/**
 * Trạng thái hội thoại lấy từ chính WhatsApp, để dashboard khớp với điện thoại:
 * - **Đã đọc**: đọc trên điện thoại (hay thiết bị khác của mình) thì số đỏ ở đây mất theo. Nguồn: danh sách hội thoại
 *   trong đợt lịch sử (`unreadCount`, `markedAsUnread`), đồng bộ trạng thái ứng dụng (`chats.update` unreadCount 0 / -1)
 *   và biên nhận "đã xem" của chính mình (`read-self`).
 * - **Lưu trữ**: cờ `archived` (đợt lịch sử + `chats.update`). Danh sách chính ẩn, xem ở mục "Đã lưu trữ".
 *
 * Đánh dấu đã đọc ở đây KHÔNG ghi yêu cầu báo "đã xem" (`seen_requested_at`): điện thoại đã đọc rồi.
 */

type ThreadRef = { threadId: string; threadType: "user" | "group" };

function threadOf(jid: string, resolve: JidResolver): ThreadRef | null {
  if (!jid || isIgnoredJid(jid)) return null;
  const bare = bareJid(jid);
  if (isGroupJid(bare)) return { threadId: bare, threadType: "group" };
  if (!isPnJid(bare) && !isLidJid(bare)) return null;
  return { threadId: resolve(bare), threadType: "user" };
}

const isoOfSeconds = (s: number | null | undefined) => (typeof s === "number" && Number.isFinite(s) && s > 0 ? new Date(s * 1000).toISOString() : null);

function latestSentAt(db: DatabaseSync, t: ThreadRef): string | null {
  const r = db.prepare("SELECT MAX(sent_at) AS m FROM messages WHERE thread_id = ? AND thread_type = ?").get(t.threadId, t.threadType) as { m: string | null };
  return r.m;
}

/** Đã đọc tới `upto` (theo giờ gửi của tin). Mốc chỉ tiến. Bỏ luôn dấu "chưa đọc" tự đánh. */
function markReadUpTo(db: DatabaseSync, t: ThreadRef, upto: string): void {
  db.prepare(
    `UPDATE threads SET last_read_at = MAX(COALESCE(last_read_at, ''), :upto), marked_unread_at = NULL
     WHERE thread_id = :id AND thread_type = :type`,
  ).run({ upto, id: t.threadId, type: t.threadType });
}

/**
 * Đợt lịch sử: WhatsApp nói hội thoại có `n` tin chưa đọc -> đặt mốc đã đọc ngay trước `n` tin mới nhất của người khác
 * (cùng bộ lọc với số đỏ). `n` = 0 -> đã đọc hết tới tin cuối WhatsApp biết.
 */
function setUnreadFromHistory(db: DatabaseSync, t: ThreadRef, n: number, bound: string | null): void {
  const upto = bound ?? latestSentAt(db, t);
  if (n <= 0) {
    if (upto) markReadUpTo(db, t, upto);
    return;
  }
  const rows = db
    .prepare(
      `SELECT sent_at FROM messages WHERE thread_id = ? AND thread_type = ? AND is_self = 0
         AND msg_type NOT IN (${NOT_CONVERSATION_SQL}) AND sent_at <= ?
       ORDER BY sent_at DESC LIMIT ?`,
    )
    .all(t.threadId, t.threadType, upto ?? "9999", n + 1) as Array<{ sent_at: string }>;
  const since = rows.length > n ? rows[n]!.sent_at : "";
  db.prepare("UPDATE threads SET last_read_at = ? WHERE thread_id = ? AND thread_type = ?").run(since, t.threadId, t.threadType);
}

export function applyChatStates(db: DatabaseSync, chats: readonly WaChatState[], resolve: JidResolver, fromHistory: boolean, nowIso: string): number {
  let changed = 0;
  inTransaction(db, () => {
    for (const c of chats) {
      const t = threadOf(c.id, resolve);
      if (!t) continue;
      const exists = db.prepare("SELECT 1 FROM threads WHERE thread_id = ? AND thread_type = ?").get(t.threadId, t.threadType);
      if (!exists) continue;
      changed++;
      if (fromHistory) {
        // Trường bằng 0 / false bị protobuf bỏ đi: thiếu nghĩa là 0 tin chưa đọc, không lưu trữ
        db.prepare("UPDATE threads SET archived = ? WHERE thread_id = ? AND thread_type = ?").run(c.archived === true ? 1 : 0, t.threadId, t.threadType);
        setUnreadFromHistory(db, t, Math.max(0, c.unreadCount ?? 0), isoOfSeconds(c.lastMessageAt));
        if (c.markedAsUnread === true) db.prepare("UPDATE threads SET marked_unread_at = ? WHERE thread_id = ? AND thread_type = ?").run(nowIso, t.threadId, t.threadType);
        continue;
      }
      if (typeof c.archived === "boolean") db.prepare("UPDATE threads SET archived = ? WHERE thread_id = ? AND thread_type = ?").run(c.archived ? 1 : 0, t.threadId, t.threadType);
      // Đồng bộ trạng thái ứng dụng: 0 = đã đọc (trên điện thoại), -1 = tự đánh dấu chưa đọc. Số dương (đếm tin mới) bỏ qua:
      // kho tự đếm tin mới.
      if (c.unreadCount === 0) {
        const upto = latestSentAt(db, t);
        if (upto) markReadUpTo(db, t, upto);
      } else if (c.unreadCount === -1) {
        db.prepare("UPDATE threads SET marked_unread_at = ? WHERE thread_id = ? AND thread_type = ?").run(nowIso, t.threadId, t.threadType);
      }
    }
  });
  return changed;
}

/**
 * Biên nhận "đã xem" của CHÍNH mình (điện thoại hay thiết bị khác đã đọc tin): đọc tới tin đó. `readBy` null = biên nhận
 * thiết bị của mình (chat 1-1); trong nhóm Baileys báo kèm người xem - chỉ lấy khi đó là mình.
 */
export function applyOwnReads(
  db: DatabaseSync,
  marks: ReadonlyArray<{ key: WaKey; readBy: string | null }>,
  resolve: JidResolver,
  self: { pn: string; lid: string | null },
): number {
  let applied = 0;
  const selfIds = new Set([self.pn, self.lid].filter((x): x is string => !!x).map((j) => resolve(bareJid(j))));
  inTransaction(db, () => {
    for (const m of marks) {
      if (m.readBy !== null && !selfIds.has(resolve(bareJid(m.readBy)))) continue;
      if (m.key.fromMe) continue;
      const t = threadOf(m.key.remoteJid, resolve);
      if (!t || !m.key.id) continue;
      const row = db.prepare("SELECT sent_at FROM messages WHERE msg_id = ? AND thread_id = ? AND thread_type = ?").get(m.key.id, t.threadId, t.threadType) as
        | { sent_at: string }
        | undefined;
      if (!row) continue;
      markReadUpTo(db, t, row.sent_at);
      applied++;
    }
  });
  return applied;
}
