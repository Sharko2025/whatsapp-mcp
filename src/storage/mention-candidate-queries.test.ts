import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sampleMessage } from "./archive-store-test-helpers.js";
import { replaceContactAliases } from "./contact-alias-store.js";
import { upsertContacts } from "./contact-store.js";
import { mentionCandidates } from "./mention-candidate-queries.js";
import { upsertMessage } from "./message-write-store.js";
import { openArchiveDatabase } from "./open-archive-database.js";

const live = { source: "live" as const, receivedAt: "2026-12-10T03:00:00.000Z" };

/** Nhóm 100 (mã WhatsApp 849000000xx@s.whatsapp.net): thành viên 11 (Quân), 12 (Huy, chưa nhắn), 13 (chưa biết tên), 99 (mình); 14 không còn trong danh sách nhưng đã nhắn */
function setup() {
  const db = openArchiveDatabase(":memory:");
  db.prepare("INSERT INTO meta (key, value) VALUES ('self_uid', '84900000099@s.whatsapp.net')").run();
  const msg = (msgId: string, senderId: string, senderName: string, hour: number, isSelf = false) =>
    upsertMessage(
      db,
      sampleMessage({ msgId, cliMsgId: `c${msgId}`, threadId: "100", threadType: "group", senderId, senderName, isSelf, sentAt: `2026-12-10T0${hour}:00:00.000Z` }),
      live,
    );
  msg("1", "84900000011@s.whatsapp.net", "Lê Quân", 1);
  msg("2", "84900000014@s.whatsapp.net", "Thoại IT", 3);
  msg("3", "84900000099@s.whatsapp.net", "Tôi", 4, true);
  const add = db.prepare("INSERT INTO group_members (group_id, user_id, position) VALUES ('100', ?, ?)");
  ["84900000011@s.whatsapp.net", "84900000012@s.whatsapp.net", "84900000013@s.whatsapp.net", "84900000099@s.whatsapp.net"].forEach((id, i) => add.run(id, i));
  upsertContacts(db, [
    { userId: "84900000011@s.whatsapp.net", displayName: "Le N Quan", avatarUrl: "https://a/11.jpg" },
    { userId: "84900000012@s.whatsapp.net", displayName: "Lê Quang Huy", avatarUrl: null },
  ]);
  replaceContactAliases(db, [{ userId: "84900000012@s.whatsapp.net", alias: "Huy kế toán" }]);
  return db;
}

describe("gợi ý nhắc tên (@) trong nhóm", () => {
  it("thành viên + người đã nhắn; bỏ mình và người chưa biết tên; người nhắn gần đây trước; tên hiển thị, tên gợi nhớ để riêng", () => {
    const db = setup();
    assert.deepEqual(mentionCandidates(db, { groupId: "100", query: "" }), [
      { userId: "84900000014@s.whatsapp.net", name: "Thoại IT", alias: null, avatarUrl: null },
      { userId: "84900000011@s.whatsapp.net", name: "Le N Quan", alias: null, avatarUrl: "https://a/11.jpg" },
      { userId: "84900000012@s.whatsapp.net", name: "Lê Quang Huy", alias: "Huy kế toán", avatarUrl: null },
    ]);
  });

  it("lọc không phân biệt dấu, theo cả tên gợi nhớ; giới hạn số người", () => {
    const db = setup();
    assert.deepEqual(mentionCandidates(db, { groupId: "100", query: "quan" }).map((c) => c.userId), ["84900000011@s.whatsapp.net", "84900000012@s.whatsapp.net"]);
    assert.deepEqual(mentionCandidates(db, { groupId: "100", query: "KẾ TOÁN" }).map((c) => c.userId), ["84900000012@s.whatsapp.net"]);
    assert.deepEqual(mentionCandidates(db, { groupId: "100", query: "thoai" }).map((c) => c.userId), ["84900000014@s.whatsapp.net"]);
    assert.equal(mentionCandidates(db, { groupId: "100", query: "", limit: 1 }).length, 1);
    assert.deepEqual(mentionCandidates(db, { groupId: "200", query: "" }), []);
  });
});
