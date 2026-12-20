import type { DatabaseSync } from "node:sqlite";
import type { Logger } from "pino";
import { applyReaction } from "../storage/message-reaction-store.js";
import { recordEdit, recordRecall, upsertMessage } from "../storage/message-write-store.js";
import { deleteMessagesForGood } from "../storage/deleted-message-store.js";
import { myDocumentsThreadId } from "../storage/my-documents-deletion-store.js";
import { getMeta } from "../storage/thread-directory-store.js";
import { applyContacts, applyGroupParticipants, applyGroups, makeDbJidResolver, recordLidMappings } from "../storage/whatsapp-directory-store.js";
import { bareJid, isLidJid } from "../whatsapp/jid.js";
import { normalizeWhatsAppMessage, type NormalizeContext } from "../whatsapp/normalize-whatsapp-message.js";
import type { WaChatState, WaContact, WaGroupMetadata, WaKey, WaLidMapping, WaReadMark } from "../whatsapp/whatsapp-port.js";
import { applyChatStates, applyOwnReads } from "../storage/whatsapp-chat-state-store.js";
import type { MessageSource } from "./archived-message-types.js";

/**
 * Sự kiện kho quan tâm, ở dạng ghi được vào nhật ký (JSON thuần của Baileys). Dùng chung cho listener live, đợt lịch
 * sử và chạy lại nhật ký, để mọi đường đi qua đúng một logic.
 */
export type ArchiveEvent =
  | { kind: "messages"; messages: unknown[]; source: "live" | "history_sync" }
  /** messages.update của Baileys: [{ key, update: { message?, messageStubType?, ... } }] */
  | { kind: "message_updates"; updates: unknown[] }
  | { kind: "message_deletes"; keys: WaKey[] }
  | { kind: "reactions"; reactions: Array<{ key: WaKey; reaction: unknown }> }
  | { kind: "contacts"; contacts: WaContact[] }
  | { kind: "groups"; groups: WaGroupMetadata[] }
  | { kind: "group_participants"; groupId: string; action: string; participants: string[] }
  | { kind: "lid_mappings"; mappings: WaLidMapping[] }
  /** Trạng thái hội thoại theo WhatsApp (`fromHistory`: danh sách hội thoại của đợt lịch sử - nói cả số chưa đọc) */
  | { kind: "chat_states"; chats: WaChatState[]; fromHistory: boolean }
  | { kind: "read_marks"; marks: WaReadMark[] };

/** `orphanFiles`: file media (trong thư mục media) của tin vừa xóa hẳn mà không tin nào còn dùng - nơi gọi xóa file */
export type IngestStats = {
  stored: number;
  recalls: number;
  edits: number;
  reactions: number;
  skipped: number;
  deleted: number;
  orphanFiles: string[];
  /** Số hội thoại đổi trạng thái đã đọc / lưu trữ theo WhatsApp */
  chatStates?: number;
};

/** Mã của mình (lưu lúc liên kết); chưa có (kho mới, chạy lại nhật ký trên máy khác) thì để trống */
function contextOf(db: DatabaseSync): NormalizeContext {
  return { selfJid: getMeta(db, "self_uid") ?? "", selfLid: getMeta(db, "self_lid"), resolve: makeDbJidResolver(db) };
}

/**
 * Ghi một sự kiện vào kho. Lỗi của TỪNG tin được bắt riêng: một tin lạ không được làm mất cả đợt lịch sử đi kèm.
 * `sourceOverride` dùng khi chạy lại nhật ký: tin mới được thêm lúc đó ghi `journal_replay` (tin đã có giữ nguồn cũ).
 */
/**
 * Bản sửa kiểu mới (điện thoại gửi `secretEncryptedMessage`, Baileys giải mã rồi báo qua messages.update với mã của TIN
 * GỐC): `{ editedMessage: { message: { conversation } } }`. Không đổi thì kho thấy trùng mã tin và bỏ qua - nên dựng lại
 * thành protocolMessage MESSAGE_EDIT như kiểu cũ để chuẩn hóa chung.
 */
function editAsProtocol(key: WaKey, message: unknown, ts: unknown): unknown {
  const inner = (message as { editedMessage?: { message?: Record<string, unknown> } } | null | undefined)?.editedMessage?.message;
  if (!inner || typeof inner !== "object" || "protocolMessage" in inner) return null;
  const seconds = typeof ts === "number" ? ts : Number(ts);
  return { protocolMessage: { type: 14, key, editedMessage: inner, ...(Number.isFinite(seconds) ? { timestampMs: seconds * 1000 } : {}) } };
}

const messageExists = (db: DatabaseSync, msgId: string) => db.prepare("SELECT 1 FROM messages WHERE msg_id = ? LIMIT 1").get(msgId) !== undefined;

export function ingestArchiveEvent(db: DatabaseSync, event: ArchiveEvent, receivedAt: Date, log: Logger, sourceOverride?: MessageSource): IngestStats {
  const stats: IngestStats = { stored: 0, recalls: 0, edits: 0, reactions: 0, skipped: 0, deleted: 0, orphanFiles: [] };
  const receivedIso = receivedAt.toISOString();
  const ctx = contextOf(db);

  const storeOne = (raw: unknown, source: MessageSource) => {
    try {
      const r = normalizeWhatsAppMessage(raw, ctx);
      switch (r.kind) {
        case "message":
          upsertMessage(db, r.message, { source: sourceOverride ?? source, receivedAt: receivedIso });
          stats.stored++;
          return;
        case "recall":
          recordRecall(db, r.recall);
          stats.recalls++;
          return;
        case "edit":
          // Bản sửa tới trước tin gốc (đợt lịch sử): bỏ qua lần này, nhật ký còn giữ để phát lại
          if (recordEdit(db, r.edit)) stats.edits++;
          else stats.skipped++;
          return;
        case "reaction":
          applyReaction(db, r.reaction);
          stats.reactions++;
          return;
        case "skip":
          stats.skipped++;
          return;
      }
    } catch (err) {
      stats.skipped++;
      const id = (raw as { key?: { id?: unknown } } | null)?.key?.id;
      log.error({ err, msgId: id }, "Không ghi được tin vào kho (vẫn còn trong nhật ký)");
    }
  };

  switch (event.kind) {
    case "messages":
      for (const m of event.messages) storeOne(m, event.source);
      break;
    case "message_updates":
      for (const u of event.updates) {
        const o = u as { key?: WaKey; update?: { message?: unknown; messageStubType?: unknown; messageTimestamp?: unknown } } | null;
        if (!o?.key || !o.update) continue;
        // Bản sửa / lệnh xóa với mọi người tới dưới dạng cập nhật: dựng lại thành một WAMessage để chuẩn hóa chung
        const hasStub = o.update.messageStubType !== undefined && o.update.messageStubType !== null;
        if (o.update.message || hasStub) {
          const ts = o.update.messageTimestamp ?? Math.floor(receivedAt.getTime() / 1000);
          const edit = editAsProtocol(o.key, o.update.message, ts);
          // Nội dung thường của tin ĐÃ có trong kho (vd Baileys xin điện thoại tải lại media rồi báo lại cả tin với link
          // mới): bỏ qua. Ghi vào sẽ đè tin gốc bằng bản không có người gửi (nhóm) và giờ gửi = giờ nhận cập nhật.
          const isProtocol = !!(o.update.message as { protocolMessage?: unknown } | null | undefined)?.protocolMessage;
          if (!edit && !isProtocol && !hasStub && o.key.id && messageExists(db, o.key.id)) {
            stats.skipped++;
            continue;
          }
          storeOne({ key: o.key, message: edit ?? o.update.message ?? undefined, messageStubType: o.update.messageStubType, messageTimestamp: ts }, "live");
        }
      }
      break;
    case "message_deletes": {
      // "Xóa ở phía tôi" (đồng bộ từ điện thoại): chỉ trong hội thoại với chính mình thì xóa hẳn khỏi kho; nơi khác giữ
      const selfChat = myDocumentsThreadId(db);
      const byThread = new Map<string, string[]>();
      for (const k of event.keys) {
        const thread = ctx.resolve(k.remoteJid);
        if (!selfChat || thread !== selfChat) continue;
        byThread.set(thread, [...(byThread.get(thread) ?? []), k.id]);
      }
      for (const [thread, ids] of byThread) {
        const r = deleteMessagesForGood(db, thread, ids, receivedIso);
        stats.deleted += r.deleted;
        stats.orphanFiles.push(...r.orphanFiles);
      }
      break;
    }
    case "reactions":
      for (const r of event.reactions) {
        const reaction = r.reaction as { key?: WaKey; text?: unknown; senderTimestampMs?: unknown } | null;
        if (!reaction?.key?.id) continue;
        // Bọc thành tin reactionMessage: chung đường với cảm xúc tới trong messages.upsert (cùng mã nên không đếm đôi)
        storeOne(
          {
            key: { ...reaction.key, remoteJid: reaction.key.remoteJid ?? r.key.remoteJid },
            messageTimestamp: Math.floor(receivedAt.getTime() / 1000),
            message: { reactionMessage: { key: r.key, text: reaction.text ?? "", senderTimestampMs: reaction.senderTimestampMs } },
          },
          "live",
        );
      }
      break;
    case "contacts":
      applyContacts(db, event.contacts, ctx.resolve);
      break;
    case "groups":
      applyGroups(db, event.groups, ctx.resolve);
      break;
    case "group_participants":
      applyGroupParticipants(db, event.groupId, event.action, event.participants, ctx.resolve, ctx.selfJid);
      break;
    case "lid_mappings":
      recordLidMappings(db, event.mappings.filter((m) => isLidJid(bareJid(m.lid))));
      break;
    case "chat_states":
      stats.chatStates = applyChatStates(db, event.chats, ctx.resolve, event.fromHistory, receivedIso);
      break;
    case "read_marks":
      stats.chatStates = applyOwnReads(db, event.marks, ctx.resolve, { pn: ctx.selfJid, lid: ctx.selfLid });
      break;
  }
  return stats;
}
