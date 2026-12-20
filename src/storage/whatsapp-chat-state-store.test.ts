import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ingestArchiveEvent } from "../archive/archive-event-ingestor.js";
import { createSilentLogger } from "../shared/logger.js";
import { chatStatesFromChats } from "../whatsapp/chat-states.js";
import { openArchiveDatabase } from "./open-archive-database.js";
import { setMeta } from "./thread-directory-store.js";
import { archivedThreadCount, listThreadsPage } from "./thread-list-queries.js";
import { threadReadState, unreadThreadCount } from "./thread-read-state-store.js";

const SELF = "84900000000@s.whatsapp.net";
const SELF_LID = "111000000000001@lid";
const LAN = "84901110001@s.whatsapp.net";
const MAI = "84901110002@s.whatsapp.net";
const GROUP = "120363000000000001@g.us";
const t0 = 1_766_000_000;

function setup() {
  const db = openArchiveDatabase(":memory:");
  setMeta(db, "self_uid", SELF);
  setMeta(db, "self_lid", SELF_LID);
  const ingest = (e: Parameters<typeof ingestArchiveEvent>[1]) => ingestArchiveEvent(db, e, new Date((t0 + 3600) * 1000), createSilentLogger());
  const msg = (remoteJid: string, id: string, s: number, extra: Record<string, unknown> = {}) => ({
    key: { remoteJid, fromMe: false, id },
    messageTimestamp: t0 + s,
    message: { conversation: `tin ${id}` },
    ...extra,
  });
  // Lan: 3 tin; Mai: 2 tin; nhóm: 2 tin của Lan - tất cả tới qua đợt lịch sử
  ingest({
    kind: "messages",
    source: "history_sync",
    messages: [
      msg(LAN, "L1", 1),
      msg(LAN, "L2", 2),
      msg(LAN, "L3", 3),
      msg(MAI, "M1", 1),
      msg(MAI, "M2", 2),
      msg(GROUP, "G1", 1, { participant: LAN }),
      msg(GROUP, "G2", 2, { participant: LAN }),
    ],
  });
  const unread = (id: string) => threadReadState(db, id, id.endsWith("@g.us") ? "group" : "user");
  return { db, ingest, unread };
}

describe("trạng thái hội thoại theo WhatsApp", () => {
  it("đợt lịch sử: số chưa đọc của từng hội thoại theo đúng điện thoại (thiếu unreadCount = đã đọc hết)", () => {
    const { ingest, unread } = setup();
    // WhatsApp chưa báo trạng thái: tin lịch sử không tính là chưa đọc (lỗi cũ: số đỏ ở hội thoại đã đọc trên điện thoại)
    assert.equal(unread(MAI).unreadCount, 0);
    ingest({ kind: "chat_states", fromHistory: true, chats: chatStatesFromChats([{ id: LAN, unreadCount: 2, conversationTimestamp: String(t0 + 3) }, { id: MAI }, { id: GROUP, unreadCount: 1 }]) });
    assert.equal(unread(LAN).unreadCount, 2);
    assert.equal(unread(MAI).unreadCount, 0);
    assert.equal(unread(GROUP).unreadCount, 1);
  });

  it("đợt lịch sử: cờ lưu trữ + đánh dấu chưa đọc; danh sách chính ẩn hội thoại lưu trữ, tìm theo tên vẫn ra", () => {
    const { db, ingest, unread } = setup();
    ingest({ kind: "chat_states", fromHistory: true, chats: chatStatesFromChats([{ id: MAI, archived: true, unreadCount: 1 }, { id: LAN, markedAsUnread: true }, { id: GROUP }]) });
    assert.equal(archivedThreadCount(db), 1);
    const main = listThreadsPage(db, { limit: 50, offset: 0, archived: "exclude" }).threads.map((t) => t.threadId);
    assert.ok(!main.includes(MAI) && main.includes(LAN));
    assert.deepEqual(listThreadsPage(db, { limit: 50, offset: 0, archived: "only" }).threads.map((t) => [t.threadId, t.archived]), [[MAI, true]]);
    assert.equal(listThreadsPage(db, { limit: 50, offset: 0 }).total, 3, "MCP / chia sẻ: không lọc");
    assert.equal(unread(LAN).markedUnread, true);
    // Tab trình duyệt: hội thoại lưu trữ (Mai, 1 chưa đọc) không tính
    assert.equal(unreadThreadCount(db), 1);
  });

  it("đồng bộ trạng thái ứng dụng: đọc trên điện thoại (0) xóa số, -1 = đánh dấu chưa đọc, bỏ / lưu trữ", () => {
    const { db, ingest, unread } = setup();
    ingest({ kind: "chat_states", fromHistory: true, chats: [{ id: LAN, unreadCount: 3 }] });
    assert.equal(unread(LAN).unreadCount, 3);
    ingest({ kind: "chat_states", fromHistory: false, chats: [{ id: LAN, unreadCount: 0 }] });
    assert.equal(unread(LAN).unreadCount, 0);
    ingest({ kind: "chat_states", fromHistory: false, chats: [{ id: MAI, unreadCount: -1 }, { id: GROUP, archived: true }] });
    assert.equal(unread(MAI).markedUnread, true);
    assert.equal(archivedThreadCount(db), 1);
    ingest({ kind: "chat_states", fromHistory: false, chats: [{ id: GROUP, archived: false }, { id: MAI, unreadCount: 5 }] });
    assert.equal(archivedThreadCount(db), 0);
    assert.equal(unread(MAI).unreadCount, 0, "số dương bỏ qua: kho tự đếm (tin lịch sử, chưa có trạng thái)");
  });

  it("biên nhận đã xem của chính mình: đọc tới tin đó; nhóm chỉ lấy khi người xem là mình (cả LID)", () => {
    const { ingest, unread } = setup();
    // Đợt lịch sử báo: cả 3 tin của Lan, 2 tin nhóm đều chưa đọc
    ingest({ kind: "chat_states", fromHistory: true, chats: [{ id: LAN, unreadCount: 3 }, { id: GROUP, unreadCount: 2 }] });
    ingest({ kind: "read_marks", marks: [{ key: { remoteJid: LAN, fromMe: false, id: "L2" }, readBy: null }] });
    assert.equal(unread(LAN).unreadCount, 1, "còn L3");
    ingest({ kind: "read_marks", marks: [{ key: { remoteJid: GROUP, fromMe: false, id: "G2" }, readBy: MAI }] });
    assert.equal(unread(GROUP).unreadCount, 2, "người khác xem: không đổi");
    ingest({ kind: "read_marks", marks: [{ key: { remoteJid: GROUP, fromMe: false, id: "G2" }, readBy: SELF_LID }] });
    assert.equal(unread(GROUP).unreadCount, 0);
    // Mốc chỉ tiến: biên nhận tin cũ hơn tới sau không làm số đỏ quay lại
    ingest({ kind: "read_marks", marks: [{ key: { remoteJid: LAN, fromMe: false, id: "L3" }, readBy: null }, { key: { remoteJid: LAN, fromMe: false, id: "L1" }, readBy: null }] });
    assert.equal(unread(LAN).unreadCount, 0);
  });

  it("hội thoại WhatsApp không gửi trạng thái: tin lịch sử không đếm, tin mới tới (live) vẫn đếm", () => {
    const { ingest, unread } = setup();
    ingest({ kind: "messages", source: "live", messages: [{ key: { remoteJid: MAI, fromMe: false, id: "M3" }, messageTimestamp: t0 + 9, message: { conversation: "mới" } }] });
    assert.equal(unread(MAI).unreadCount, 1);
  });

  it("đọc dạng Chat của Baileys: Long, chuỗi số, lấy giờ tin cuối lớn nhất", () => {
    assert.deepEqual(chatStatesFromChats([{ id: LAN, unreadCount: "3", archived: false, lastMsgTimestamp: { low: 100, high: 0 }, conversationTimestamp: 90 }, { nope: 1 }]), [
      { id: LAN, unreadCount: 3, archived: false, lastMessageAt: 100 },
    ]);
  });
});
