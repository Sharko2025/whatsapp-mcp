import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { LastMessagePreview } from "../archive-api-types";
import { previewParts, listTime } from "./list-time-and-preview";

const TZ = "Asia/Ho_Chi_Minh";
const NOW = new Date("2026-10-29T04:00:00.000Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

describe("listTime", () => {
  it("giây, phút, giờ, ngày (tới 7), rồi ngày/tháng; khác năm thêm năm", () => {
    assert.equal(listTime(ago(20_000), TZ, "vi", NOW), "Vài giây");
    assert.equal(listTime(ago(20 * 60_000), TZ, "vi", NOW), "20 phút");
    assert.equal(listTime(ago(3 * 3_600_000), TZ, "vi", NOW), "3 giờ");
    assert.equal(listTime(ago(7 * 86_400_000), TZ, "vi", NOW), "7 ngày");
    assert.equal(listTime("2026-10-21T03:00:00.000Z", TZ, "vi", NOW), "21/10");
    // 18h UTC ngày 31/12/2025 là 1h sáng 01/01/2026 giờ VN: tính năm theo giờ của kho
    assert.equal(listTime("2025-12-31T18:00:00.000Z", TZ, "vi", NOW), "01/01");
    assert.equal(listTime("2025-03-05T03:00:00.000Z", TZ, "vi", NOW), "05/03/25");
    assert.equal(listTime(null, TZ, "vi", NOW), "");
  });

  it("tiếng Anh: Just now, 20m, 3h, 7d; ngày giữ dạng 21/10", () => {
    assert.equal(listTime(ago(20_000), TZ, "en", NOW), "Just now");
    assert.equal(listTime(ago(20 * 60_000), TZ, "en", NOW), "20m");
    assert.equal(listTime(ago(3 * 3_600_000), TZ, "en", NOW), "3h");
    assert.equal(listTime(ago(5 * 86_400_000), TZ, "en", NOW), "5d");
    assert.equal(listTime("2026-10-21T03:00:00.000Z", TZ, "en", NOW), "21/10");
  });
});

const last = (o: Partial<LastMessagePreview>): LastMessagePreview => ({
  isSelf: false,
  senderName: "Lã Văn Khê",
  msgType: "webchat",
  text: "",
  attachmentKind: null,
  attachmentName: null,
  recalled: false,
  ...o,
});

describe("previewParts", () => {
  it('tin mình gửi: "Bạn: " + tên file kèm ghim', () => {
    assert.deepEqual(previewParts(last({ isSelf: true, attachmentKind: "file", attachmentName: "Video mau.mp4" }), "user", "vi"), {
      prefix: "Bạn: ",
      icon: "file",
      text: "Video mau.mp4",
    });
  });

  it("tin người khác trong nhóm: TÊN ĐẦY ĐỦ + dòng đầu; 1-1 thì không có tiền tố", () => {
    assert.deepEqual(previewParts(last({ text: "\nchào cả nhà\ndòng 2" }), "group", "vi"), { prefix: "Lã Văn Khê: ", icon: null, text: "chào cả nhà" });
    assert.equal(previewParts(last({ text: "hi" }), "user", "vi").prefix, "");
  });

  it("ảnh / video: biểu tượng + chữ", () => {
    assert.deepEqual(previewParts(last({ attachmentKind: "photo" }), "group", "vi"), { prefix: "Lã Văn Khê: ", icon: "image", text: "Hình ảnh" });
    assert.deepEqual(previewParts(last({ attachmentKind: "video" }), "user", "vi"), { prefix: "", icon: "video", text: "Video" });
  });

  it("sticker, thu hồi hiện nhãn", () => {
    assert.equal(previewParts(last({ msgType: "sticker", text: "[sticker]", attachmentKind: "sticker" }), "user", "vi").text, "Sticker");
    assert.equal(previewParts(last({ text: "x", recalled: true }), "user", "vi").text, "Tin nhắn đã được thu hồi");
  });
});

describe("previewParts tiếng Anh", () => {
  it('"You: ", Photo, Voice message, tin đã thu hồi', () => {
    assert.equal(previewParts(last({ isSelf: true, text: "hi" }), "user", "en").prefix, "You: ");
    assert.equal(previewParts(last({ attachmentKind: "photo" }), "group", "en").text, "Photo");
    assert.equal(previewParts(last({ attachmentKind: "voice" }), "user", "en").text, "Voice message");
    assert.equal(previewParts(last({ text: "x", recalled: true }), "user", "en").text, "This message was deleted");
    assert.equal(previewParts(last({ attachmentKind: "file" }), "user", "en").text, "File");
  });
});
