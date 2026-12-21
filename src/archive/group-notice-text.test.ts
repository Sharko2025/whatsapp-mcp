import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { groupNoticeText } from "./group-notice-text.js";
import type { GroupNotice } from "./message-extras.js";

const ME = "84900000001@s.whatsapp.net";
const NAMES: Record<string, string> = { "84900000002@s.whatsapp.net": "Lan", "84900000003@s.whatsapp.net": "Minh", "84900000004@s.whatsapp.net": "Hoa" };
const names = { selfUid: ME, nameOf: (uid: string) => NAMES[uid] ?? null };
const notice = (kind: GroupNotice["kind"], o: Partial<GroupNotice> = {}): GroupNotice => ({ kind, actorId: ME, targetIds: [], value: null, ...o });
const both = (n: GroupNotice) => [groupNoticeText(n, names, "en").text, groupNoticeText(n, names, "vi").text];

describe("thông báo nhóm: tiếng Anh / tiếng Việt", () => {
  it("câu theo loại sự kiện, tên theo danh bạ, mình là You / Bạn", () => {
    const lan = "84900000002@s.whatsapp.net";
    assert.deepEqual(both(notice("added", { targetIds: [lan] })), ["You added Lan", "Bạn đã thêm Lan"]);
    assert.deepEqual(both(notice("added", { actorId: lan, targetIds: [lan] })), ["Lan joined", "Lan đã tham gia"]);
    assert.deepEqual(both(notice("created", { value: "Team" })), ['You created the group "Team"', 'Bạn đã tạo nhóm "Team"']);
    assert.deepEqual(both(notice("left", { actorId: lan })), ["Lan left", "Lan đã rời nhóm"]);
    assert.deepEqual(both(notice("subject", { value: "Mới" })), ['You changed the group name to "Mới"', 'Bạn đã đổi tên nhóm thành "Mới"']);
    assert.deepEqual(both(notice("settings", { value: "announce" })), ["You changed the group settings: announce", "Bạn đã đổi cài đặt nhóm: announce"]);
    assert.deepEqual(both(notice("removed", { actorId: null, targetIds: ["84999999999@s.whatsapp.net"] })), ["Someone removed +84999999999", "Ai đó đã xóa +84999999999"]);
  });

  it("danh sách tên: và / and, quá 3 người thì gộp; số ít / số nhiều tiếng Anh", () => {
    const ids = Object.keys(NAMES);
    assert.deepEqual(both(notice("promoted", { targetIds: ids.slice(0, 1) })), ["Lan is now an admin", "Lan giờ là quản trị viên"]);
    assert.deepEqual(both(notice("promoted", { targetIds: ids.slice(0, 2) })), ["Lan and Minh are now admins", "Lan và Minh giờ là quản trị viên"]);
    const four = [...ids, "84900000005@s.whatsapp.net"];
    assert.deepEqual(both(notice("added", { targetIds: four })), ["You added Lan, Minh, Hoa and 1 other", "Bạn đã thêm Lan, Minh, Hoa và 1 người khác"]);
  });

  it("tên in đậm đúng vị trí ở cả hai ngôn ngữ", () => {
    const n = notice("added", { targetIds: ["84900000002@s.whatsapp.net"] });
    for (const lang of ["en", "vi"] as const) {
      const r = groupNoticeText(n, names, lang);
      assert.deepEqual(r.bold.map((b) => r.text.slice(b.start, b.end)), [lang === "en" ? "You" : "Bạn", "Lan"]);
    }
  });

  it("mặc định (BACKEND_TEXT_LANG, từ phase 3): tiếng Anh", () => {
    assert.equal(groupNoticeText(notice("icon"), names).text, "You changed the group photo");
  });
});
