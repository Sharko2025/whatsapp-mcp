import type { DatabaseSync } from "node:sqlite";
import type { Logger } from "pino";
import { contactsNeedingLookup, markContactLookup, upsertContacts } from "../storage/contact-store.js";
import { groupsMissingName, markGroupNameLookup, upsertGroupNames } from "../storage/thread-directory-store.js";
import { applyGroups, makeDbJidResolver } from "../storage/whatsapp-directory-store.js";
import type { WhatsAppConnection } from "../whatsapp/whatsapp-port.js";

const RETRY_AFTER_MS = 24 * 3_600_000;

/**
 * Hỏi WhatsApp phần danh bạ kho còn thiếu, TỪNG mục một, cách nhau `gapMs`: tên + thành viên + ảnh của nhóm đã có tin
 * mà chưa biết, ảnh đại diện của người đã nhắn. Không hỏi khi chưa nối. WhatsApp báo bị giới hạn (rate-overlimit) thì
 * nghỉ `rateLimitPauseMs`. Danh bạ điện thoại / thông tin nhóm cũng tới theo sự kiện (contacts.upsert, groups.update) -
 * vòng này chỉ lấp chỗ thiếu.
 */
export function startDirectoryLookupLoop(d: {
  conn: WhatsAppConnection;
  db: DatabaseSync;
  log: Logger;
  gapMs: number;
  rateLimitPauseMs: number;
}): () => void {
  const { conn, db, log } = d;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;

  const step = async (): Promise<number> => {
    if (!conn.isOpen()) return 30_000;
    const now = new Date();
    const retryBefore = new Date(now.getTime() - RETRY_AFTER_MS).toISOString();
    const group = groupsMissingName(db, 1, retryBefore)[0];
    if (group) {
      markGroupNameLookup(db, [group], now.toISOString());
      const meta = await conn.groupMetadata(group);
      applyGroups(db, [meta], makeDbJidResolver(db));
      const avatar = await conn.profilePictureUrl(group);
      if (avatar) upsertGroupNames(db, [{ threadId: group, name: meta.subject ?? null, avatarUrl: avatar }]);
      log.debug({ group, members: meta.participants?.length ?? 0 }, "Đã hỏi thông tin nhóm");
      return d.gapMs;
    }
    const person = contactsNeedingLookup(db, 1, retryBefore)[0];
    if (person) {
      markContactLookup(db, [person], now.toISOString());
      const avatar = await conn.profilePictureUrl(person);
      if (avatar) upsertContacts(db, [{ userId: person, displayName: null, avatarUrl: avatar }]);
      return d.gapMs;
    }
    return 10 * 60_000;
  };

  const loop = async () => {
    if (stopped) return;
    let delay = d.gapMs;
    try {
      delay = await step();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const limited = /rate-overlimit|429/i.test(msg);
      delay = limited ? d.rateLimitPauseMs : d.gapMs;
      log.warn({ err: msg, pauseMs: delay }, limited ? "WhatsApp giới hạn hỏi danh bạ - nghỉ" : "Hỏi danh bạ lỗi");
    }
    if (!stopped) timer = setTimeout(loop, Math.max(1_000, delay));
  };
  timer = setTimeout(loop, 15_000);
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}
