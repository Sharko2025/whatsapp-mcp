import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseEnv } from "../config/env-schema.js";
import { draftMessageTool } from "../mcp/outbox-send-tool-handlers.js";
import { createSilentLogger } from "../shared/logger.js";
import { sampleMessage } from "../storage/archive-store-test-helpers.js";
import { replaceGroupMembers } from "../storage/group-member-store.js";
import { findThread } from "../storage/message-read-queries.js";
import { upsertMessage } from "../storage/message-write-store.js";
import { openArchiveDatabase } from "../storage/open-archive-database.js";
import { getOutboxItem, listOutbox, type OutboxMention } from "../storage/outbox-store.js";
import { OutboxSender } from "./outbox-sender-loop.js";
import { resolveOutboxMentions } from "./resolve-outbox-mentions.js";

const env = parseEnv({});
const NOW = new Date("2026-11-08T03:00:00.000Z");
const live = { source: "live" as const, receivedAt: NOW.toISOString() };

/** Nhóm g-1 (mã WhatsApp 84900000xxx@s.whatsapp.net): Mango (101) và Mc (102) là thành viên; Papaya (103) chỉ từng nhắn trong nhóm (nhóm đông, danh sách thiếu) */
function setup() {
  const db = openArchiveDatabase(":memory:");
  upsertMessage(db, sampleMessage({ msgId: "1", threadId: "g-1", threadType: "group", senderId: "84900000103@s.whatsapp.net", senderName: "Papaya" }), live);
  upsertMessage(db, sampleMessage({ msgId: "2", threadId: "u-lan", senderId: "u-lan", senderName: "Lan" }), live);
  replaceGroupMembers(db, "g-1", ["84900000101@s.whatsapp.net", "84900000102@s.whatsapp.net"], 40);
  return db;
}

describe("nhắc tên (@) trong tin gửi vào nhóm", () => {
  it("nhận mã chỉ có số, mã đầy đủ, hoặc LID đã biết số; lưu một dạng mã số", () => {
    const db = setup();
    db.prepare("INSERT INTO wa_lid_map (lid, pn, updated_at) VALUES ('201234567890123@lid', '84900000102@s.whatsapp.net', '2026-11-08T00:00:00.000Z')").run();
    const group = findThread(db, "g-1")!;
    const text = "@Mango @Mc @Mc";
    assert.deepEqual(
      resolveOutboxMentions(db, group, text, [
        { userId: "84900000101", text: "@Mango" },
        { userId: "84900000102@s.whatsapp.net", text: "@Mc" },
        { userId: "201234567890123@lid", text: "@Mc" },
      ]),
      [
        { uid: "84900000101@s.whatsapp.net", pos: 0, len: 6 },
        { uid: "84900000102@s.whatsapp.net", pos: 7, len: 3 },
        { uid: "84900000102@s.whatsapp.net", pos: 11, len: 3 },
      ],
    );
    assert.match((resolveOutboxMentions(db, group, "@Mango", [{ userId: "abc@x", text: "@Mango" }]) as { error: string }).error, /is invalid/);
  });

  it("tự tìm vị trí + độ dài từng đoạn @Tên theo đúng thứ tự, đơn vị ký tự JS", () => {
    const db = setup();
    const group = findThread(db, "g-1")!;
    const text = "@Mango mai họp lúc mấy giờ, @Papaya nhắn lại giúp nhé. @Mango nhớ mang laptop";
    const r = resolveOutboxMentions(db, group, text, [
      { userId: "84900000101@s.whatsapp.net", text: "@Mango" },
      { userId: "84900000103@s.whatsapp.net", text: "@Papaya" },
      { userId: "84900000101@s.whatsapp.net", text: "@Mango" },
    ]);
    assert.deepEqual(r, [
      { uid: "84900000101@s.whatsapp.net", pos: 0, len: 6 },
      { uid: "84900000103@s.whatsapp.net", pos: text.indexOf("@Papaya"), len: 7 },
      { uid: "84900000101@s.whatsapp.net", pos: text.lastIndexOf("@Mango"), len: 6 },
    ]);
    assert.deepEqual(resolveOutboxMentions(db, group, "@Lã Văn Khê ơi", [{ userId: "84900000102@s.whatsapp.net", text: "@Lã Văn Khê" }]), [{ uid: "84900000102@s.whatsapp.net", pos: 0, len: 11 }]);
  });

  it("từ chối: tin 1-1, người ngoài nhóm, đoạn @ không có trong tin, thiếu @", () => {
    const db = setup();
    const group = findThread(db, "g-1")!;
    const err = (r: unknown) => (r as { error?: string }).error ?? "";
    assert.match(err(resolveOutboxMentions(db, findThread(db, "u-lan")!, "@Lan ơi", [{ userId: "u-lan", text: "@Lan" }])), /only work in groups/);
    assert.match(err(resolveOutboxMentions(db, group, "@Ai đó", [{ userId: "84900000999@s.whatsapp.net", text: "@Ai đó" }])), /is not a member of this group/);
    assert.match(err(resolveOutboxMentions(db, group, "chào chị", [{ userId: "84900000101@s.whatsapp.net", text: "@Mango" }])), /"@Mango" is not in the message text/);
    assert.match(err(resolveOutboxMentions(db, group, "Mango ơi", [{ userId: "84900000101@s.whatsapp.net", text: "Mango" }])), /must start with @/);
    assert.deepEqual(resolveOutboxMentions(db, group, "không nhắc ai", undefined), []);
  });

  it("tool MCP lưu danh sách nhắc vào hàng đợi; sai thì không tạo mục nào", () => {
    const db = setup();
    const ctx = { db, env, readOnly: false, now: () => NOW };
    const ok = draftMessageTool(ctx, { thread_id: "g-1", text: "@Mango gửi lịch họp giúp nhé", mentions: [{ user_id: "84900000101@s.whatsapp.net", text: "@Mango" }] });
    assert.equal(ok.ok, true);
    assert.deepEqual(listOutbox(db, { limit: 5 })[0]!.mentions, [{ uid: "84900000101@s.whatsapp.net", pos: 0, len: 6 }]);
    const bad = draftMessageTool(ctx, { thread_id: "g-1", text: "@Mango khác", mentions: [{ user_id: "84900000999@s.whatsapp.net", text: "@Mango" }] });
    assert.equal(bad.ok, false);
    assert.equal(listOutbox(db, { limit: 5 }).length, 1);
  });

  it("daemon gửi kèm danh sách nhắc; tin không nhắc ai thì danh sách rỗng", async () => {
    const db = setup();
    const ctx = { db, env, readOnly: false, now: () => NOW };
    draftMessageTool(ctx, { thread_id: "g-1", text: "@Mango chị xem nhé", mentions: [{ user_id: "84900000101@s.whatsapp.net", text: "@Mango" }] });
    draftMessageTool(ctx, { thread_id: "g-1", text: "tin thường" });
    db.prepare("UPDATE outbox SET status = 'approved', approved_at = ?").run(NOW.toISOString());
    const calls: Array<{ text: string; mentions: OutboxMention[] }> = [];
    let clock = NOW;
    const sender = new OutboxSender({
      db,
      env,
      log: createSilentLogger(),
      sendText: async (_threadId, _type, text, mentions) => {
        calls.push({ text, mentions });
        return { msgId: String(500 + calls.length) };
      },
      forward: async () => ({ msgId: null }),
      sendTyping: async () => {},
      sleep: async () => {},
      isListenerConnected: () => true,
      isReadOnly: () => false,
      now: () => clock,
      random: () => 0,
    });
    await sender.tick();
    clock = new Date(clock.getTime() + 10_000);
    await sender.tick();
    assert.deepEqual(calls, [
      { text: "@Mango chị xem nhé", mentions: [{ uid: "84900000101@s.whatsapp.net", pos: 0, len: 6 }] },
      { text: "tin thường", mentions: [] },
    ]);
    assert.equal(getOutboxItem(db, 1)!.status, "sent");
  });
});
