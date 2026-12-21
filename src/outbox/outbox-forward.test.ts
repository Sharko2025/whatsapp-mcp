import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseEnv } from "../config/env-schema.js";
import { createSilentLogger } from "../shared/logger.js";
import { sampleMessage } from "../storage/archive-store-test-helpers.js";
import { upsertMessage } from "../storage/message-write-store.js";
import { openArchiveDatabase } from "../storage/open-archive-database.js";
import { listThreadsPage } from "../storage/thread-list-queries.js";
import { replaceFriendDirectory } from "../storage/thread-directory-store.js";
import { getOutboxItem, listOutbox } from "../storage/outbox-store.js";
import { enqueueForward, MAX_FORWARD_ITEMS, MAX_FORWARD_TARGETS } from "./enqueue-forward-request.js";
import { OutboxSender } from "./outbox-sender-loop.js";

const NOW = new Date("2026-03-10T07:00:00.000Z");
const env = parseEnv({ SEND_SINGLE_MIN_GAP_SECONDS: "3" });
const live = (sentAt: string) => ({ source: "live" as const, receivedAt: sentAt });

function setup() {
  const db = openArchiveDatabase(":memory:");
  replaceFriendDirectory(db, [{ threadId: "u-lan", name: "Lan" }]);
  upsertMessage(db, sampleMessage({ msgId: "T1", text: "Chào anh", sentAt: "2026-03-10T03:00:00.000Z" }), live("2026-03-10T03:00:00.000Z"));
  upsertMessage(db, sampleMessage({ msgId: "G0", threadId: "g-1", threadType: "group", senderId: "u-b", text: "chào nhóm", sentAt: "2026-03-10T03:01:00.000Z" }), live(NOW.toISOString()));
  upsertMessage(db, sampleMessage({ msgId: "L1", threadId: "u-la", senderId: "u-la", senderName: "Người lạ", text: "xin chào", sentAt: "2026-03-10T03:02:00.000Z" }), live(NOW.toISOString()));
  const ctx = { db, env, readOnly: false, now: () => NOW, lang: "vi" as const };
  const idOf = (msgId: string) => (db.prepare("SELECT id FROM messages WHERE msg_id = ?").get(msgId) as { id: number }).id;
  return { db, ctx, idOf };
}

describe("chuyển tiếp nguyên tin tới nhiều hội thoại", () => {
  it("mỗi nơi một mục hàng đợi cùng mã nhóm, lời nhắn đi ngay sau tin chuyển tiếp", () => {
    const { db, ctx, idOf } = setup();
    const r = enqueueForward(ctx, { messageIds: [idOf("T1")], threadIds: ["u-lan", "g-1"], note: "xem nhé", createdBy: "mcp" });
    assert.ok(r.ok);
    assert.equal(r.ids.length, 4);
    const items = r.ids.map((id) => getOutboxItem(db, id)!);
    assert.deepEqual(
      items.map((i) => [i.threadId, i.forwardOf, i.text, i.batchId === r.batchId]),
      [
        ["u-lan", idOf("T1"), "", true],
        ["u-lan", null, "xem nhé", true],
        ["g-1", idOf("T1"), "", true],
        ["g-1", null, "xem nhé", true],
      ],
    );
  });

  it("ảnh / file / mọi loại tin đều chuyển tiếp nguyên tin (không tải file lên lại)", () => {
    const { db, ctx } = setup();
    upsertMessage(db, sampleMessage({ msgId: "P1", msgType: "image", text: "", attachments: [{ kind: "photo", remoteUrl: "/v/1", fileName: null, declaredSize: null }] }), live(NOW.toISOString()));
    const id = (db.prepare("SELECT id FROM messages WHERE msg_id = 'P1'").get() as { id: number }).id;
    const r = enqueueForward(ctx, { messageIds: [id], threadIds: ["u-lan"], createdBy: "mcp" });
    assert.ok(r.ok);
    const item = getOutboxItem(db, r.ids[0]!)!;
    assert.deepEqual([item.forwardOf, item.files], [id, []]);
  });

  it("từ chối và không tạo mục nào: tin đã xóa với mọi người, thông báo nhóm, tin nhập từ máy, quá nhiều nơi, hội thoại lạ, chưa chọn ai, số Chỉ đọc", () => {
    const { db, ctx, idOf } = setup();
    upsertMessage(db, sampleMessage({ msgId: "N1", msgType: "group_event", threadId: "g-1", threadType: "group", text: "x đã thêm y" }), live(NOW.toISOString()));
    upsertMessage(db, sampleMessage({ msgId: "I1", text: "nhập" }), { source: "import", receivedAt: NOW.toISOString() });
    db.prepare("UPDATE messages SET recalled_at = ? WHERE msg_id = 'L1'").run(NOW.toISOString());
    for (const [ids, threads, readOnly] of [
      [[idOf("L1")], ["u-lan"], false],
      [[idOf("N1")], ["u-lan"], false],
      [[idOf("I1")], ["u-lan"], false],
      [[idOf("T1")], Array.from({ length: MAX_FORWARD_TARGETS + 1 }, (_, i) => `u-${i}`), false],
      [[idOf("T1")], ["u-khong-co"], false],
      [[idOf("T1")], [], false],
      [[idOf("T1")], ["u-lan"], true],
    ] as const) {
      const r = enqueueForward({ ...ctx, readOnly }, { messageIds: [...ids], threadIds: [...threads], createdBy: "mcp" });
      assert.equal(r.ok, false, JSON.stringify(threads.slice(0, 2)));
    }
    assert.equal(listOutbox(db, { limit: 100 }).length, 0);
  });

  it("chọn nhiều tin: mỗi nơi các tin theo thứ tự thời gian, lời nhắn cuối; bỏ qua tin không chuyển được; vượt trần thì từ chối", () => {
    const { db, ctx, idOf } = setup();
    db.prepare("UPDATE messages SET recalled_at = ? WHERE msg_id = 'L1'").run(NOW.toISOString());
    const r = enqueueForward(ctx, { messageIds: [idOf("G0"), idOf("L1"), idOf("T1")], threadIds: ["u-lan"], note: "đây", createdBy: "mcp" });
    assert.ok(r.ok);
    assert.deepEqual([r.messages, r.skipped], [2, 1]);
    assert.deepEqual(r.ids.map((id) => getOutboxItem(db, id)!.forwardOf), [idOf("T1"), idOf("G0"), null]);
    const many = Array.from({ length: MAX_FORWARD_TARGETS }, (_, i) => `u-${i}`);
    for (const t of many) upsertMessage(db, sampleMessage({ msgId: `M${t}`, threadId: t, senderId: t }), live(NOW.toISOString()));
    const ids = Array.from({ length: 3 }, (_, i) => {
      upsertMessage(db, sampleMessage({ msgId: `X${i}`, sentAt: `2026-03-10T04:0${i}:00.000Z` }), live(NOW.toISOString()));
      return idOf(`X${i}`);
    });
    assert.ok(ids.length * many.length > MAX_FORWARD_ITEMS);
    const tooMany = enqueueForward(ctx, { messageIds: ids, threadIds: many, createdBy: "mcp" });
    assert.equal(tooMany.ok, false);
  });

  it("daemon: tin chuyển tiếp đi bằng đường chuyển tiếp, lời nhắn bằng tin chữ thường; không giả đang soạn", async () => {
    const { db, ctx, idOf } = setup();
    const r = enqueueForward(ctx, { messageIds: [idOf("T1")], threadIds: ["u-lan"], note: "xem nhé", createdBy: "mcp" });
    assert.ok(r.ok);
    const calls: string[] = [];
    let clock = NOW;
    const sender = new OutboxSender({
      db,
      env,
      log: createSilentLogger(),
      sendText: async (threadId, _type, text) => (calls.push(`text ${threadId} ${text}`), { msgId: "S1" }),
      forward: async (item) => (calls.push(`forward ${item.threadId} #${item.forwardOf}`), { msgId: "F1" }),
      sendTyping: async () => void calls.push("typing"),
      sleep: async () => {},
      isListenerConnected: () => true,
      isReadOnly: () => false,
      now: () => clock,
      random: () => 0,
    });
    await sender.tick();
    clock = new Date(clock.getTime() + 10_000);
    await sender.tick();
    assert.deepEqual(calls, [`forward u-lan #${idOf("T1")}`, "typing", "text u-lan xem nhé"]);
    assert.deepEqual(r.ids.map((id) => getOutboxItem(db, id)!.status), ["sent", "sent"]);
  });

  it("danh sách hội thoại lọc được chỉ nhóm / chỉ người trong danh bạ (tab của hộp Chuyển tiếp)", () => {
    const { db } = setup();
    const ids = (kind: "group" | "friend") => listThreadsPage(db, { limit: 50, offset: 0, kind }).threads.map((t) => t.threadId);
    assert.deepEqual(ids("group"), ["g-1"]);
    assert.deepEqual(ids("friend"), ["u-lan"]);
  });
});
