import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseWhatsAppExportChat, zonedLocalToUtcIso } from "./parse-whatsapp-export-chat.js";

describe("đọc file Xuất đoạn chat của WhatsApp", () => {
  it("iOS: giây, tin nhiều dòng, file đính kèm, thông báo hệ thống, ký tự ẩn LRM", () => {
    const txt = [
      "\uFEFF[19/12/2026, 09:15:02] Nhóm Dự Án: \u200eTin nhắn và cuộc gọi được mã hóa đầu cuối.",
      "[19/12/2026, 09:15:30] Lan: Chào cả nhà",
      "dòng thứ hai",
      "\u200e[19/12/2026, 09:16:10] Lan: \u200e<attached: 00000012-PHOTO-2026-12-19-09-16-10.jpg>",
      "[19/12/2026, 09:17:00] Tôi: \u200eimage omitted",
      "\u200e[19/12/2026, 09:18:00] Lan đã thêm Minh",
    ].join("\n");
    const p = parseWhatsAppExportChat(txt);
    assert.equal(p.format, "ios");
    assert.equal(p.dateOrder, "dmy");
    assert.equal(p.entries.length, 5);
    assert.deepEqual(p.entries[1], { local: { y: 2026, m: 12, d: 19, h: 9, mi: 15, s: 30 }, sender: "Lan", text: "Chào cả nhà\ndòng thứ hai", attachment: null });
    assert.deepEqual(p.entries[2]!.attachment, { fileName: "00000012-PHOTO-2026-12-19-09-16-10.jpg" });
    assert.deepEqual(p.entries[3]!.attachment, { omitted: true });
    assert.equal(p.entries[4]!.sender, null, "thông báo hệ thống không có người gửi");
  });

  it("Android tiếng Anh: tháng/ngày đoán từ số > 12, giờ AM/PM, năm 2 chữ số, file đính kèm", () => {
    const txt = ["12/19/26, 9:15 PM - Lan: Hi", "12/19/26, 12:05 AM - Me: IMG-20261219-WA0001.jpg (file attached)", "caption here", "12/19/26, 9:20 PM - Lan: <Media omitted>"].join("\n");
    const p = parseWhatsAppExportChat(txt);
    assert.equal(p.format, "android");
    assert.equal(p.dateOrder, "mdy");
    assert.deepEqual(p.entries[0]!.local, { y: 2026, m: 12, d: 19, h: 21, mi: 15, s: 0 });
    assert.equal(p.entries[1]!.local.h, 0);
    assert.deepEqual(p.entries[1]!.attachment, { fileName: "IMG-20261219-WA0001.jpg" });
    assert.equal(p.entries[1]!.text, "caption here");
    assert.deepEqual(p.entries[2]!.attachment, { omitted: true });
  });

  it("Android tiếng Việt, không đoán được thứ tự thì theo tùy chọn (mặc định ngày/tháng)", () => {
    const txt = "05/03/2026, 08:00 - Lan: <Đã bỏ qua tệp phương tiện>\n05/03/2026, 08:01 - Lan: ok";
    assert.deepEqual(parseWhatsAppExportChat(txt).entries[0]!.local, { y: 2026, m: 3, d: 5, h: 8, mi: 0, s: 0 });
    assert.deepEqual(parseWhatsAppExportChat(txt, { dateOrder: "mdy" }).entries[0]!.local, { y: 2026, m: 5, d: 3, h: 8, mi: 0, s: 0 });
    assert.deepEqual(parseWhatsAppExportChat(txt).entries[0]!.attachment, { omitted: true });
  });

  it("không phải file xuất WhatsApp thì báo lỗi rõ", () => {
    assert.throws(() => parseWhatsAppExportChat("xin chào\nkhông có ngày giờ"), /Không nhận ra định dạng/);
  });

  it("đổi giờ địa phương sang UTC theo múi giờ (kể cả giờ mùa hè)", () => {
    assert.equal(zonedLocalToUtcIso({ y: 2026, m: 12, d: 19, h: 9, mi: 15, s: 0 }, "Asia/Ho_Chi_Minh"), "2026-12-19T02:15:00.000Z");
    assert.equal(zonedLocalToUtcIso({ y: 2026, m: 7, d: 1, h: 12, mi: 0, s: 0 }, "Europe/Berlin"), "2026-07-01T10:00:00.000Z");
    assert.equal(zonedLocalToUtcIso({ y: 2026, m: 1, d: 1, h: 12, mi: 0, s: 0 }, "Europe/Berlin"), "2026-01-01T11:00:00.000Z");
  });
});
