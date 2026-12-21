import type { DatabaseSync } from "node:sqlite";
import type { Logger } from "pino";
import { ingestArchiveEvent, type ArchiveEvent, type IngestStats } from "../archive/archive-event-ingestor.js";
import { appendJournal } from "../archive/raw-event-journal.js";
import { removeOrphanMediaFiles } from "../media/remove-orphan-media-files.js";
import { recordBackfillRun } from "../storage/backfill-run-store.js";
import { recordConnectionEvent } from "../storage/connection-event-store.js";
import { isGroupJid } from "./jid.js";
import { chatStatesFromChats } from "./chat-states.js";
import type { WaEvent, WaGroupMetadata, WhatsAppConnection } from "./whatsapp-port.js";
import { sessionT } from "../i18n/server-text.js";

/** Hội thoại trong đợt lịch sử (Conversation của WhatsApp): nhóm có `name` = tên nhóm */
export function groupNamesFromChats(chats: readonly unknown[]): WaGroupMetadata[] {
  const out: WaGroupMetadata[] = [];
  for (const c of chats) {
    const chat = c as { id?: unknown; name?: unknown };
    if (typeof chat.id === "string" && isGroupJid(chat.id) && typeof chat.name === "string" && chat.name.trim()) out.push({ id: chat.id, subject: chat.name.trim() });
  }
  return out;
}

/**
 * Nghe một phiên WhatsApp và ghi kho: MỌI sự kiện ghi nhật ký nguyên văn TRƯỚC (đúng dạng `ArchiveEvent` để phát lại
 * y hệt), rồi mới chuẩn hóa + ghi kho. Parser sai thì dữ liệu vẫn còn trong nhật ký.
 * Kết nối: ghi mỗi lần mở / đóng (để biết khoảng không nghe); bị hủy liên kết thì báo `onLoggedOut`.
 */
export type ArchiveListenerHandle = {
  stop: () => void;
  isConnected: () => boolean;
  retryInfo: WhatsAppConnection["retryInfo"];
  reconnectNow: () => boolean;
};

export function startArchiveListener(d: {
  conn: WhatsAppConnection;
  db: DatabaseSync;
  journalDir: string;
  mediaDir: string;
  log: Logger;
  onLoggedOut: () => void;
  /** Gọi sau mỗi sự kiện đã ghi kho (dashboard đẩy cập nhật trực tiếp) */
  onStored?: (stats: IngestStats) => void;
}): ArchiveListenerHandle {
  const { db, log } = d;
  let historyRun: { startedAt: string; items: number; batches: number } | null = null;

  const ingest = (event: ArchiveEvent) => {
    const at = new Date();
    appendJournal(d.journalDir, { at: at.toISOString(), event: event.kind, payload: event });
    const stats = ingestArchiveEvent(db, event, at, log);
    if (stats.orphanFiles.length) removeOrphanMediaFiles(d.mediaDir, stats.orphanFiles);
    if (stats.stored || stats.recalls || stats.edits || stats.reactions || stats.deleted || stats.chatStates) d.onStored?.(stats);
    return stats;
  };

  const finishHistory = (outcome: "complete" | "incomplete", detail: string | null) => {
    if (!historyRun) return;
    recordBackfillRun(db, { queue: "history_sync", startedAt: historyRun.startedAt, finishedAt: new Date().toISOString(), pages: historyRun.batches, items: historyRun.items, outcome, detail });
    log.info({ batches: historyRun.batches, items: historyRun.items, outcome }, "Xong đợt lịch sử điện thoại gửi");
    historyRun = null;
  };

  const onEvent = (e: WaEvent) => {
    try {
      switch (e.type) {
        case "connection":
          if (e.state === "open") recordConnectionEvent(db, "connected");
          else if (e.state === "closed") {
            recordConnectionEvent(db, e.loggedOut ? "logged_out" : "closed", { code: e.closeCode ?? null, detail: e.closeReason ?? null });
            finishHistory("incomplete", sessionT().t("backfillDisconnected"));
            if (e.loggedOut) d.onLoggedOut();
          }
          return;
        case "messages":
          ingest({ kind: "messages", messages: e.messages, source: "live" });
          return;
        case "history": {
          historyRun ??= { startedAt: new Date().toISOString(), items: 0, batches: 0 };
          // Danh bạ + cặp LID trước tin: tin trong đợt quy mã về số điện thoại ngay
          if (e.lidPnMappings.length) ingest({ kind: "lid_mappings", mappings: e.lidPnMappings });
          if (e.contacts.length) ingest({ kind: "contacts", contacts: e.contacts });
          // Tên nhóm có sẵn trong danh sách hội thoại của đợt lịch sử - khỏi chờ vòng hỏi danh bạ (mỗi nhóm cách 20 giây)
          const groupNames = groupNamesFromChats(e.chats);
          if (groupNames.length) ingest({ kind: "groups", groups: groupNames });
          const stats = ingest({ kind: "messages", messages: e.messages, source: "history_sync" });
          // Sau tin: số chưa đọc của đợt lịch sử đặt mốc theo tin đã vào kho; lưu trữ
          const chatStates = chatStatesFromChats(e.chats);
          if (chatStates.length) ingest({ kind: "chat_states", chats: chatStates, fromHistory: true });
          historyRun.items += stats.stored;
          historyRun.batches++;
          log.info({ messages: e.messages.length, stored: stats.stored, progress: e.progress, isLatest: e.isLatest }, "Đợt lịch sử từ điện thoại");
          if (e.isLatest || e.progress === 100) finishHistory("complete", null);
          return;
        }
        case "message_updates":
          ingest({ kind: "message_updates", updates: e.updates });
          return;
        case "message_deletes":
          ingest({ kind: "message_deletes", keys: e.keys });
          return;
        case "reactions":
          ingest({ kind: "reactions", reactions: e.reactions });
          return;
        case "contacts":
          ingest({ kind: "contacts", contacts: e.contacts });
          return;
        case "groups":
          ingest({ kind: "groups", groups: e.groups });
          return;
        case "group_participants":
          ingest({ kind: "group_participants", groupId: e.groupId, action: e.action, participants: e.participants });
          return;
        case "lid_mappings":
          ingest({ kind: "lid_mappings", mappings: e.mappings });
          return;
        case "chats":
          ingest({ kind: "chat_states", chats: e.chats, fromHistory: false });
          return;
        case "read_marks":
          ingest({ kind: "read_marks", marks: e.marks });
          return;
      }
    } catch (err) {
      // Lỗi ghi kho (đĩa đầy, DB khóa lâu) không được làm chết phiên: nhật ký đã ghi (nếu kịp) để phát lại
      log.error({ err, type: e.type }, "Không xử lý được sự kiện WhatsApp");
    }
  };

  const off = d.conn.onEvent(onEvent);
  if (d.conn.isOpen()) recordConnectionEvent(db, "connected");
  return {
    stop: () => {
      off();
      finishHistory("incomplete", sessionT().t("backfillStopped"));
      recordConnectionEvent(db, "stopped");
    },
    isConnected: () => d.conn.isOpen(),
    retryInfo: () => d.conn.retryInfo(),
    reconnectNow: () => d.conn.reconnectNow(),
  };
}
