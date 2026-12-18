import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseEnv } from "../config/env-schema.js";
import { draftMessageTool } from "../mcp/outbox-send-tool-handlers.js";
import { createSilentLogger } from "../shared/logger.js";
import { sampleMessage } from "../storage/archive-store-test-helpers.js";
import { upsertMessage } from "../storage/message-write-store.js";
import { openArchiveDatabase } from "../storage/open-archive-database.js";
import { getOutboxItem, listOutbox } from "../storage/outbox-store.js";
import { mentionTextForWhatsApp } from "../whatsapp/outbox-whatsapp-content.js";
import { OutboxSender } from "./outbox-sender-loop.js";

const env = parseEnv({});
const NOW = new Date("2026-11-09T03:00:00.000Z");
const live = { source: "live" as const, receivedAt: NOW.toISOString() };
/** Hội thoại u-lan có: tin chữ, ảnh, thông báo, tin đã xóa với mọi người; u-binh có một tin */
function setup() {
  const db = openArchiveDatabase(":memory:");
  const add = (msgId: string, o: Parameters<typeof sampleMessage>[0]) =>
    upsertMessage(db, sampleMessage({ msgId, cliMsgId: `c${msgId}`, sentAt: `2026-11-08T0${msgId.slice(-1)}:00:00.000Z`, ...o }), live);
  add("801", { text: "Mai họp lúc mấy giờ?" });
  add("803", { msgType: "image", text: "" });
  add("804", { msgType: "group_event", text: "Lan đã thêm Bình" });
  add("805", { text: "tin đã thu hồi", rawJson: "{}" });
  db.prepare("UPDATE messages SET recalled_at = ? WHERE msg_id = '805'").run(NOW.toISOString());
  add("806", { threadId: "u-binh", senderId: "u-binh", senderName: "Bình", text: "chào" });
  const idOf = (msgId: string) => (db.prepare("SELECT id FROM messages WHERE msg_id = ?").get(msgId) as { id: number }).id;
  return { db, ctx: { db, env, readOnly: false, now: () => NOW }, idOf };
}

describe("gửi tin trả lời một tin (ô trích dẫn như Zalo)", () => {
  it("chụp tin gốc: số tin trong kho, mã WhatsApp, người gửi, chữ", () => {
    const { db, ctx, idOf } = setup();
    for (const [msgId, text] of [["801", "8h nhé"], ["803", "ảnh đẹp"]] as const) {
      assert.equal(draftMessageTool(ctx, { thread_id: "u-lan", text, reply_to: idOf(msgId) }).ok, true);
    }
    const byText = new Map(listOutbox(db, { limit: 10 }).map((i) => [i.text, i.replyTo]));
    assert.deepEqual(byText.get("8h nhé"), { messageId: idOf("801"), msgId: "801", senderId: "u-lan", text: "Mai họp lúc mấy giờ?" });
    assert.deepEqual(byText.get("ảnh đẹp"), { messageId: idOf("803"), msgId: "803", senderId: "u-lan", text: "" });
  });

  it("từ chối: tin của hội thoại khác, không có trong kho, đã xóa với mọi người, thông báo nhóm - không tạo mục nào", () => {
    const { db, ctx, idOf } = setup();
    const err = (reply_to: number) => {
      const r = draftMessageTool(ctx, { thread_id: "u-lan", text: `trả lời ${reply_to}`, reply_to });
      assert.equal(r.ok, false);
      return (r as { error?: string }).error ?? "";
    };
    assert.match(err(idOf("806")), /Không thấy tin #\d+ trong hội thoại/);
    assert.match(err(999_999), /Không thấy tin/);
    assert.match(err(idOf("805")), /đã bị xóa với mọi người/);
    assert.match(err(idOf("804")), /thông báo nhóm/);
    assert.equal(listOutbox(db, { limit: 10 }).length, 0);
  });

  it("nhắc tên: '@Tên' đổi thành '@<số>' + danh sách mã như WhatsApp cần", () => {
    assert.deepEqual(mentionTextForWhatsApp("chào", []), { text: "chào", jids: [] });
    assert.deepEqual(mentionTextForWhatsApp("@Mango ok @Lan nhé", [{ uid: "84901110001@s.whatsapp.net", pos: 0, len: 6 }, { uid: "84901110002", pos: 10, len: 4 }]), {
      text: "@84901110001 ok @84901110002 nhé",
      jids: ["84901110001@s.whatsapp.net", "84901110002@s.whatsapp.net"],
    });
  });

  it("daemon gửi kèm tin gốc; tin thường thì không", async () => {
    const { db, ctx, idOf } = setup();
    draftMessageTool(ctx, { thread_id: "u-lan", text: "8h nhé", reply_to: idOf("801") });
    draftMessageTool(ctx, { thread_id: "u-lan", text: "tin thường" });
    db.prepare("UPDATE outbox SET status = 'approved', approved_at = ?").run(NOW.toISOString());
    const calls: Array<{ text: string; replyMsgId: string | null }> = [];
    let clock = NOW;
    const sender = new OutboxSender({
      db,
      env,
      log: createSilentLogger(),
      sendText: async (_threadId, _type, text, _mentions, replyTo) => {
        calls.push({ text, replyMsgId: replyTo?.msgId ?? null });
        return { msgId: String(900 + calls.length) };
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
      { text: "8h nhé", replyMsgId: "801" },
      { text: "tin thường", replyMsgId: null },
    ]);
    assert.equal(getOutboxItem(db, 1)!.status, "sent");
  });
});
