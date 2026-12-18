import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sampleMessage } from "./archive-store-test-helpers.js";
import { replaceContactAliases } from "./contact-alias-store.js";
import { upsertContacts } from "./contact-store.js";
import { readThread } from "./message-read-queries.js";
import { upsertMessage } from "./message-write-store.js";
import { openArchiveDatabase } from "./open-archive-database.js";

const live = { source: "live" as const, receivedAt: "2026-11-06T00:00:00.000Z" };
const A = "84901110001@s.whatsapp.net";
const B = "84901110002@s.whatsapp.net";
const C = "84901110003@s.whatsapp.net";

describe("đọc tin có nhắc tên", () => {
  it("chữ tin thường và tin có thẻ link: '@<số>' tô xanh, đổi sang tên trong danh bạ (rồi tên tự đặt); người lạ giữ '@<số>'", () => {
    const db = openArchiveDatabase(":memory:");
    upsertContacts(db, [{ userId: A, displayName: "Lục Khuê Mẫn", avatarUrl: null }, { userId: B, displayName: "Ngạn", avatarUrl: null }]);
    replaceContactAliases(db, [{ userId: B, alias: "Chị Lan" }]);
    upsertMessage(db, sampleMessage({ msgId: "1", text: "Dạ @84901110001, @84901110002, @84901110003 xem giúp *nhé*", extrasJson: JSON.stringify({ mentions: [A, B, C] }) }), live);
    upsertMessage(
      db,
      sampleMessage({
        msgId: "2",
        sentAt: "2026-10-28T03:01:00.000Z",
        text: "Báo cáo xong @84901110001\nhttps://docs.google.com/document/d/1/edit",
        extrasJson: JSON.stringify({ mentions: [A], link: { url: "https://docs.google.com/document/d/1/edit", title: "Báo cáo" } }),
      }),
      live,
    );
    const [plain, link] = readThread(db, { threadId: "u-lan", threadType: "user", limit: 10 });
    assert.equal(plain!.text, "Dạ @Lục Khuê Mẫn, @Chị Lan, @84901110003 xem giúp nhé");
    const shown = (t: string, spans: Array<{ start: number; end: number; mention?: boolean }>) => spans.filter((s) => s.mention).map((s) => t.slice(s.start, s.end));
    assert.deepEqual(shown(plain!.text, plain!.textStyles), ["@Lục Khuê Mẫn", "@Chị Lan", "@84901110003"]);
    // Định dạng sau chỗ nhắc dời đúng theo tên dài hơn
    const bold = plain!.textStyles.find((s) => s.bold)!;
    assert.equal(plain!.text.slice(bold.start, bold.end), "nhé");
    assert.equal(link!.link?.text, "Báo cáo xong @Lục Khuê Mẫn\nhttps://docs.google.com/document/d/1/edit");
    assert.deepEqual(shown(link!.link!.text, link!.link!.textStyles), ["@Lục Khuê Mẫn"]);
  });
});
