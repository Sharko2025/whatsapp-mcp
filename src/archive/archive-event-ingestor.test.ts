import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSilentLogger } from "../shared/logger.js";
import { openArchiveDatabase } from "../storage/open-archive-database.js";
import { setMeta } from "../storage/thread-directory-store.js";
import { ingestArchiveEvent } from "./archive-event-ingestor.js";

const SELF = "84900000000@s.whatsapp.net";
const LAN = "84901110001@s.whatsapp.net";
const at = 1_766_000_000;

function setup() {
  const db = openArchiveDatabase(":memory:");
  setMeta(db, "self_uid", SELF);
  const ingest = (e: Parameters<typeof ingestArchiveEvent>[1]) => ingestArchiveEvent(db, e, new Date((at + 60) * 1000), createSilentLogger());
  ingest({ kind: "messages", source: "live", messages: [{ key: { remoteJid: LAN, fromMe: false, id: "M1" }, messageTimestamp: String(at), message: { conversation: "bản đầu" } }] });
  const row = () => db.prepare("SELECT text, edited_at, recalled_at FROM messages WHERE msg_id = 'M1'").get() as { text: string; edited_at: string | null; recalled_at: string | null };
  return { db, ingest, row };
}

describe("ingest cập nhật tin từ WhatsApp thật", () => {
  it("bản sửa kiểu mới (secretEncryptedMessage -> messages.update { editedMessage }) sửa tin gốc", () => {
    const { ingest, row } = setup();
    ingest({ kind: "message_updates", updates: [{ key: { remoteJid: LAN, fromMe: false, id: "M1" }, update: { message: { editedMessage: { message: { conversation: "bản đã sửa" } } }, messageTimestamp: at + 30 } }] });
    assert.equal(row().text, "bản đã sửa");
    assert.ok(row().edited_at, "có giờ sửa");
  });

  it("xóa với mọi người tới với enum dạng tên (REVOKE) vẫn ghi tin bị xóa", () => {
    const { ingest, row } = setup();
    ingest({ kind: "messages", source: "live", messages: [{ key: { remoteJid: LAN, fromMe: false, id: "P1" }, messageTimestamp: String(at + 40), message: { protocolMessage: { type: "REVOKE", key: { remoteJid: LAN, fromMe: false, id: "M1" } } } }] });
    assert.ok(row().recalled_at, "tin gốc đã đánh dấu bị xóa");
  });

  it("vỏ secretEncryptedMessage không thêm tin nào vào hội thoại", () => {
    const { db, ingest } = setup();
    ingest({ kind: "messages", source: "live", messages: [{ key: { remoteJid: LAN, fromMe: false, id: "X1" }, messageTimestamp: at + 50, message: { secretEncryptedMessage: { targetMessageKey: { id: "M1" }, secretEncType: "MESSAGE_EDIT" } } }] });
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM messages").get() as { n: number }).n, 1);
  });
});

describe("tải lại media không ghi đè tin gốc", () => {
  it("messages.update mang cả tin (Baileys xin điện thoại tải lại file) bỏ qua khi tin đã có: giữ người gửi và giờ gửi", () => {
    const db = openArchiveDatabase(":memory:");
    setMeta(db, "self_uid", SELF);
    const GROUP = "120363000000000001@g.us";
    const ingest = (e: Parameters<typeof ingestArchiveEvent>[1], when: number) => ingestArchiveEvent(db, e, new Date(when * 1000), createSilentLogger());
    const image = { imageMessage: { url: "https://mmg.whatsapp.net/old", mimetype: "image/jpeg", mediaKey: "a2V5", directPath: "/old" } };
    ingest({ kind: "messages", source: "history_sync", messages: [{ key: { remoteJid: GROUP, fromMe: false, id: "IMG1" }, participant: LAN, messageTimestamp: at, message: image }] }, at + 10);
    const before = db.prepare("SELECT sender_id, sent_at, source, raw_json FROM messages WHERE msg_id = 'IMG1'").get();
    // Hai giờ sau: bản cập nhật chỉ có key (không participant) + tin với link mới
    const stats = ingest(
      { kind: "message_updates", updates: [{ key: { remoteJid: GROUP, fromMe: false, id: "IMG1" }, update: { message: { imageMessage: { ...image.imageMessage, directPath: "/new" } } } }] },
      at + 7200,
    );
    assert.equal(stats.stored, 0);
    assert.deepEqual(db.prepare("SELECT sender_id, sent_at, source, raw_json FROM messages WHERE msg_id = 'IMG1'").get(), before);
    assert.equal((db.prepare("SELECT sender_id FROM messages WHERE msg_id = 'IMG1'").get() as { sender_id: string }).sender_id, LAN);
  });
});
