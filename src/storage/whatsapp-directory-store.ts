import type { DatabaseSync } from "node:sqlite";
import { inTransaction } from "../shared/db-transaction.js";
import { bareJid, isGroupJid, isLidJid, isPnJid, type JidResolver } from "../whatsapp/jid.js";
import type { WaContact, WaGroupMetadata, WaLidMapping } from "../whatsapp/whatsapp-port.js";
import { replaceGroupMembers, addGroupMembers, removeGroupMembers } from "./group-member-store.js";

/**
 * Danh bạ WhatsApp trong kho: cặp LID <-> số điện thoại, liên hệ (tên trong danh bạ điện thoại + tên tự đặt), nhóm
 * (tên, thành viên). Mọi mã ghi vào kho đã qua `resolve` (LID -> số khi biết).
 */

/** Số điện thoại (dạng JID) của một LID, nếu kho đã biết */
export function pnForLidFromDb(db: DatabaseSync, lid: string): string | null {
  return (db.prepare("SELECT pn FROM wa_lid_map WHERE lid = ?").get(bareJid(lid)) as { pn: string } | undefined)?.pn ?? null;
}

export function makeDbJidResolver(db: DatabaseSync): JidResolver {
  const stmt = db.prepare("SELECT pn FROM wa_lid_map WHERE lid = ?");
  return (jid) => {
    const bare = bareJid(jid);
    if (!isLidJid(bare)) return bare;
    return (stmt.get(bare) as { pn: string } | undefined)?.pn ?? bare;
  };
}

/**
 * Ghi cặp LID -> số. Kho đã có hội thoại / tin / liên hệ dưới mã LID (nhận trước khi biết số) thì GỘP sang mã số:
 * một người là một hội thoại. Trả số cặp mới.
 */
export function recordLidMappings(db: DatabaseSync, mappings: readonly WaLidMapping[]): number {
  let added = 0;
  const now = new Date().toISOString();
  inTransaction(db, () => {
    const get = db.prepare("SELECT pn FROM wa_lid_map WHERE lid = ?");
    const put = db.prepare("INSERT INTO wa_lid_map (lid, pn, updated_at) VALUES (?, ?, ?) ON CONFLICT (lid) DO UPDATE SET pn = excluded.pn, updated_at = excluded.updated_at");
    for (const m of mappings) {
      const lid = bareJid(m.lid);
      const pn = bareJid(m.pn);
      if (!isLidJid(lid) || !isPnJid(pn)) continue;
      const old = (get.get(lid) as { pn: string } | undefined)?.pn;
      if (old === pn) continue;
      put.run(lid, pn, now);
      mergeLidIntoPn(db, lid, pn);
      added++;
    }
  });
  return added;
}

function mergeLidIntoPn(db: DatabaseSync, lid: string, pn: string): void {
  const lidThread = db.prepare("SELECT * FROM threads WHERE thread_id = ? AND thread_type = 'user'").get(lid) as Record<string, unknown> | undefined;
  if (lidThread) {
    db.prepare(
      `INSERT INTO threads (thread_id, thread_type, name, is_friend, last_message_at, updated_at, avatar_url, pinned_at, last_read_at)
       VALUES (?, 'user', ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (thread_id, thread_type) DO UPDATE SET
         name = COALESCE(threads.name, excluded.name), is_friend = MAX(threads.is_friend, excluded.is_friend),
         last_message_at = MAX(COALESCE(threads.last_message_at, ''), COALESCE(excluded.last_message_at, '')),
         avatar_url = COALESCE(threads.avatar_url, excluded.avatar_url), pinned_at = COALESCE(threads.pinned_at, excluded.pinned_at),
         last_read_at = MAX(COALESCE(threads.last_read_at, ''), COALESCE(excluded.last_read_at, ''))`,
    ).run(pn, lidThread.name as string | null, Number(lidThread.is_friend), lidThread.last_message_at as string | null, new Date().toISOString(), lidThread.avatar_url as string | null, lidThread.pinned_at as string | null, lidThread.last_read_at as string | null);
    db.prepare("DELETE FROM threads WHERE thread_id = ? AND thread_type = 'user'").run(lid);
  }
  db.prepare("UPDATE messages SET thread_id = ? WHERE thread_id = ? AND thread_type = 'user'").run(pn, lid);
  db.prepare("UPDATE messages SET sender_id = ? WHERE sender_id = ?").run(pn, lid);
  db.prepare("UPDATE message_reaction_taps SET reactor_id = ? WHERE reactor_id = ?").run(pn, lid);
  db.prepare("UPDATE message_reaction_taps SET thread_id = ? WHERE thread_id = ?").run(pn, lid);
  db.prepare("UPDATE outbox SET thread_id = ? WHERE thread_id = ? AND thread_type = 'user'").run(pn, lid);
  db.prepare("UPDATE OR IGNORE group_members SET user_id = ? WHERE user_id = ?").run(pn, lid);
  db.prepare("DELETE FROM group_members WHERE user_id = ?").run(lid);
  const lidContact = db.prepare("SELECT display_name, avatar_url, alias FROM contacts WHERE user_id = ?").get(lid) as Record<string, string | null> | undefined;
  if (lidContact) {
    db.prepare(
      `INSERT INTO contacts (user_id, display_name, avatar_url, alias, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET display_name = COALESCE(contacts.display_name, excluded.display_name),
         avatar_url = COALESCE(contacts.avatar_url, excluded.avatar_url), alias = COALESCE(contacts.alias, excluded.alias)`,
    ).run(pn, lidContact.display_name ?? null, lidContact.avatar_url ?? null, lidContact.alias ?? null, new Date().toISOString());
    db.prepare("DELETE FROM contacts WHERE user_id = ?").run(lid);
  }
}

/**
 * Liên hệ WhatsApp gửi (lúc liên kết, khi danh bạ điện thoại đổi): `name` = tên lưu trong danh bạ điện thoại (ghi vào
 * `alias`, ưu tiên hiện), `notify` / `verifiedName` = tên người đó tự đặt. Người có trong danh bạ điện thoại thì hội
 * thoại 1-1 với họ được đánh dấu `is_friend` - cổng gửi chỉ cho gửi tới hội thoại đã có / người trong danh bạ.
 */
export function applyContacts(db: DatabaseSync, contacts: readonly WaContact[], resolve: JidResolver): number {
  const mappings: WaLidMapping[] = [];
  for (const c of contacts) {
    const ids = [c.id, c.lid, c.phoneNumber].filter((x): x is string => typeof x === "string");
    const lid = ids.find(isLidJid);
    const pn = ids.find(isPnJid);
    if (lid && pn) mappings.push({ lid, pn });
  }
  recordLidMappings(db, mappings);
  const now = new Date().toISOString();
  let n = 0;
  inTransaction(db, () => {
    const upsert = db.prepare(
      `INSERT INTO contacts (user_id, display_name, alias, avatar_url, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET display_name = COALESCE(excluded.display_name, contacts.display_name),
         alias = COALESCE(excluded.alias, contacts.alias), avatar_url = COALESCE(excluded.avatar_url, contacts.avatar_url),
         updated_at = excluded.updated_at`,
    );
    const friend = db.prepare(
      `INSERT INTO threads (thread_id, thread_type, name, is_friend, updated_at) VALUES (?, 'user', ?, 1, ?)
       ON CONFLICT (thread_id, thread_type) DO UPDATE SET is_friend = 1, name = COALESCE(excluded.name, threads.name)`,
    );
    for (const c of contacts) {
      if (!c.id || isGroupJid(c.id)) continue;
      const id = resolve(c.phoneNumber ?? c.id);
      const alias = c.name?.trim() || null;
      const shown = c.notify?.trim() || c.verifiedName?.trim() || null;
      const avatar = c.imgUrl && c.imgUrl !== "changed" && /^https:\/\//.test(c.imgUrl) ? c.imgUrl : null;
      upsert.run(id, shown, alias, avatar, now);
      if (alias) friend.run(id, alias, now);
      n++;
    }
  });
  return n;
}

/** Thông tin nhóm (lúc liên kết, khi nhóm đổi, khi hỏi groupMetadata): tên, thành viên. Mình ở trong nhóm = gửi được */
export function applyGroups(db: DatabaseSync, groups: readonly WaGroupMetadata[], resolve: JidResolver): number {
  const now = new Date().toISOString();
  let n = 0;
  for (const g of groups) {
    if (!g.id || !isGroupJid(g.id)) continue;
    const id = bareJid(g.id);
    db.prepare(
      `INSERT INTO threads (thread_id, thread_type, name, is_friend, updated_at) VALUES (?, 'group', ?, 1, ?)
       ON CONFLICT (thread_id, thread_type) DO UPDATE SET name = COALESCE(excluded.name, threads.name), is_friend = 1,
         updated_at = excluded.updated_at, name_lookup_attempts = 0`,
    ).run(id, g.subject?.trim() || null, now);
    if (Array.isArray(g.participants) && g.participants.length > 0) {
      const mappings = g.participants
        .map((p) => ({ lid: [p.id, p.lid].find((x): x is string => !!x && isLidJid(x)), pn: [p.id, p.phoneNumber].find((x): x is string => !!x && isPnJid(x)) }))
        .filter((m): m is WaLidMapping => !!m.lid && !!m.pn);
      recordLidMappings(db, mappings);
      replaceGroupMembers(db, id, g.participants.map((p) => resolve(p.phoneNumber ?? p.id)), g.size ?? g.participants.length);
      const seen = db.prepare("INSERT INTO contacts (user_id, updated_at) VALUES (?, ?) ON CONFLICT (user_id) DO NOTHING");
      for (const p of g.participants) seen.run(resolve(p.phoneNumber ?? p.id), now);
    }
    n++;
  }
  return n;
}

/** Thành viên vào / ra nhóm (sự kiện group-participants.update) */
export function applyGroupParticipants(db: DatabaseSync, groupId: string, action: string, participants: readonly string[], resolve: JidResolver, selfJid: string): void {
  const ids = participants.map(resolve);
  if (action === "add") addGroupMembers(db, bareJid(groupId), ids);
  else if (action === "remove" || action === "leave") {
    removeGroupMembers(db, bareJid(groupId), ids);
    // Mình bị xóa / rời nhóm: không gửi vào nhóm đó nữa
    if (ids.includes(bareJid(selfJid))) db.prepare("UPDATE threads SET is_friend = 0 WHERE thread_id = ? AND thread_type = 'group'").run(bareJid(groupId));
  }
}
