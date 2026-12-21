import type { DatabaseSync } from "node:sqlite";
import type { ThreadKind } from "../archive/archived-message-types.js";
import { isDeletedMessage } from "./deleted-message-store.js";
import { archiveDisplayT, BACKEND_TEXT_LANG } from "../i18n/server-text.js";
import type { Lang } from "../shared/i18n/lang.js";

/** Một lần thả cảm xúc (hoặc gỡ), đã chuẩn hóa từ sự kiện WhatsApp */
export type ReactionInput = {
  /** id riêng của LẦN thả này (key.id của tin reaction) - khóa khử trùng */
  actionId: string;
  /** msg_id của các tin được thả cảm xúc */
  targetMsgIds: string[];
  reactorId: string;
  /** Emoji; chuỗi rỗng = gỡ cảm xúc của người này trên tin */
  icon: string;
  reactedAt: string;
  threadId: string;
  threadType: ThreadKind;
};

/**
 * Một loại cảm xúc trên tin: `count` = số người đang thả loại này (WhatsApp: mỗi người một cảm xúc), `names` = ai,
 * `tapIds` = mã các lần thả đã đếm (web gộp cảm xúc của album theo mã này).
 */
export type ReactionSummary = { icon: string; emoji: string | null; count: number; mine: boolean; names: string[]; tapIds: string[] };

/**
 * Ghi một lần bấm. Sự kiện lặp (lấy bù, phát lại nhật ký) bị bỏ nhờ khóa (tin, id lần bấm),
 * nên đếm không bị nhân đôi; thứ tự tới không quan trọng vì lúc đọc mới tính theo mốc giờ. Tin đã xóa khỏi kho thì bỏ qua.
 */
export function applyReaction(db: DatabaseSync, r: ReactionInput): void {
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO message_reaction_taps (msg_id, action_id, reactor_id, icon, reacted_at, thread_id, thread_type)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const msgId of r.targetMsgIds) if (!isDeletedMessage(db, msgId)) stmt.run(msgId, r.actionId, r.reactorId, r.icon, r.reactedAt, r.threadId, r.threadType);
}

type TapRow = { msg_id: string; action_id: string; reactor_id: string; icon: string; reacted_at: string; display_name: string | null };

/**
 * Cảm xúc hiện tại của các tin, gộp theo loại (loại được thả đầu tiên đứng trước). WhatsApp: mỗi người chỉ MỘT cảm xúc
 * trên một tin - lần thả mới nhất của người đó thay mọi lần trước; lần mới nhất là gỡ (chuỗi rỗng) thì người đó không còn.
 */
export function reactionSummaries(
  db: DatabaseSync,
  msgIds: string[],
  selfUid: string | null,
  lang: Lang = BACKEND_TEXT_LANG,
): Map<string, ReactionSummary[]> {
  const out = new Map<string, ReactionSummary[]>();
  if (msgIds.length === 0) return out;
  const rows = db
    .prepare(
      `SELECT t.msg_id, t.action_id, t.reactor_id, t.icon, t.reacted_at, COALESCE(c.alias, c.display_name) AS display_name FROM message_reaction_taps t
       LEFT JOIN contacts c ON c.user_id = t.reactor_id
       WHERE t.msg_id IN (${msgIds.map(() => "?").join(",")}) ORDER BY t.reacted_at, t.action_id`,
    )
    .all(...msgIds) as TapRow[];

  const you = archiveDisplayT(lang).t("you");
  // Lần thả mới nhất của từng người trên từng tin (rows đã xếp theo giờ)
  const latest = new Map<string, TapRow>();
  for (const row of rows) latest.set(`${row.msg_id}|${row.reactor_id}`, row);

  for (const row of latest.values()) {
    if (row.icon === "") continue;
    const list = out.get(row.msg_id) ?? [];
    let s = list.find((x) => x.icon === row.icon);
    if (!s) {
      s = { icon: row.icon, emoji: row.icon, count: 0, mine: false, names: [], tapIds: [] };
      list.push(s);
    }
    const mine = selfUid !== null && row.reactor_id === selfUid;
    const name = mine ? you : (row.display_name ?? row.reactor_id);
    s.count++;
    s.tapIds.push(row.action_id);
    s.mine ||= mine;
    if (!s.names.includes(name)) s.names.push(name);
    out.set(row.msg_id, list);
  }
  return out;
}
