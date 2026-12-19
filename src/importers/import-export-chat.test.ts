import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { claimNextAttachment } from "../storage/attachment-queue-store.js";
import { sampleMessage } from "../storage/archive-store-test-helpers.js";
import { readThread } from "../storage/message-read-queries.js";
import { upsertMessage } from "../storage/message-write-store.js";
import { openArchiveDatabase } from "../storage/open-archive-database.js";
import { setMeta } from "../storage/thread-directory-store.js";
import { importExportEntries } from "./import-export-chat.js";
import { parseWhatsAppExportChat } from "./parse-whatsapp-export-chat.js";

const SELF = "84900000001@s.whatsapp.net";
const LAN = "84901110001@s.whatsapp.net";
const MINH = "84901110002@s.whatsapp.net";
const GROUP = "120363000000000001@g.us";

function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wa-import-"));
  const db = openArchiveDatabase(":memory:");
  setMeta(db, "self_uid", SELF);
  db.prepare("INSERT INTO contacts (user_id, alias, display_name, updated_at) VALUES (?, ?, ?, '2026-01-01')").run(MINH, "Minh Kế Toán", "Minh");
  const filesDir = path.join(root, "export");
  fs.mkdirSync(filesDir);
  fs.writeFileSync(path.join(filesDir, "00000012-PHOTO-2026-12-19-09-16-10.jpg"), "anh-that");
  return { db, filesDir, mediaDir: path.join(root, "media") };
}

describe("nhập file Xuất đoạn chat vào kho", () => {
  it("1-1: mình / người kia đúng chiều, giờ đổi sang UTC, file trong bản xuất được chép vào kho", () => {
    const { db, filesDir, mediaDir } = setup();
    upsertMessage(db, sampleMessage({ msgId: "X1", threadId: LAN, senderId: LAN, text: "Ảnh hôm qua", sentAt: "2026-12-19T02:20:00.000Z" }), { source: "history_sync", receivedAt: "2026-12-19T03:00:00.000Z" });
    const txt = [
      "[19/12/2026, 09:15:30] Lan: Chào bạn",
      "[19/12/2026, 09:15:50] Tôi Đây: Chào Lan",
      "\u200e[19/12/2026, 09:16:10] Lan: \u200e<attached: 00000012-PHOTO-2026-12-19-09-16-10.jpg>",
      "\u200e[19/12/2026, 09:17:00] Lan: \u200e<attached: 00000013-AUDIO-2026-12-19-09-17-00.opus>",
      "[19/12/2026, 09:20:30] Lan: Ảnh hôm qua",
    ].join("\n");
    const r = importExportEntries(db, {
      entries: parseWhatsAppExportChat(txt).entries,
      target: { threadId: LAN, threadType: "user", threadName: "Lan" },
      meName: "tôi đây",
      timeZone: "Asia/Ho_Chi_Minh",
      filesDir,
      mediaDir,
    });
    assert.deepEqual([r.imported, r.alreadyInArchive, r.files, r.filesMissing], [4, 1, 1, 1], "tin đã có từ lịch sử điện thoại không nhập lại");
    const msgs = readThread(db, { threadId: LAN, threadType: "user", limit: 20 });
    const chao = msgs.find((m) => m.text === "Chào Lan")!;
    assert.equal(chao.isSelf, true);
    assert.equal(chao.senderId, SELF);
    assert.equal(chao.source, "import");
    assert.equal(msgs.find((m) => m.text === "Chào bạn")!.sentAt, "2026-12-19T02:15:30.000Z");
    const photo = msgs.find((m) => m.msgType === "image")!;
    assert.equal(photo.attachments[0]!.status, "done");
    assert.equal(msgs.find((m) => m.msgType === "voice")!.attachments[0]!.status, "failed");
    assert.equal(claimNextAttachment(db, "2099-01-01T00:00:00.000Z"), null, "bộ tải không bao giờ đi tải file nhập từ máy");
  });

  it("nhóm: người gửi tra theo tên trong danh bạ, tên lạ giữ nguyên; dòng mang tên nhóm là thông báo; nhập lại không trùng", () => {
    const { db, mediaDir } = setup();
    const txt = [
      "[19/12/2026, 09:00:00] Nhóm Dự Án: \u200eTin nhắn và cuộc gọi được mã hóa đầu cuối.",
      "[19/12/2026, 09:01:00] Minh Kế Toán: Gửi báo cáo",
      "[19/12/2026, 09:02:00] Người Lạ: Chào nhóm",
      "[19/12/2026, 09:02:00] Người Lạ: Chào nhóm",
    ].join("\n");
    const run = () =>
      importExportEntries(db, {
        entries: parseWhatsAppExportChat(txt).entries,
        target: { threadId: GROUP, threadType: "group", threadName: "Nhóm Dự Án" },
        meName: "Tôi",
        timeZone: "Asia/Ho_Chi_Minh",
        filesDir: null,
        mediaDir,
      });
    assert.equal(run().imported, 4, "hai tin giống hệt cùng phút vẫn là hai tin");
    assert.equal(run().imported, 0, "nhập lại: không trùng");
    const msgs = readThread(db, { threadId: GROUP, threadType: "group", limit: 20 });
    assert.equal(msgs.find((m) => m.text === "Gửi báo cáo")!.senderId, MINH);
    assert.equal(msgs.find((m) => m.text === "Chào nhóm")!.senderId, "import:Người Lạ");
    assert.equal(msgs.find((m) => m.text.includes("mã hóa"))!.msgType, "system");
  });
});
