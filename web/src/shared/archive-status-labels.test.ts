import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { eventKindInfo, outboxStatusLabel, unavailableFileLabel } from "./archive-status-labels";
import { opensInBrowser } from "./same-origin-media-url";

describe("file chưa xem được: chữ báo trước trong danh sách", () => {
  it("file đã bị xóa khỏi máy chủ thì 'Đã hết hạn'; file đã tải thì không báo; còn lại theo trạng thái", () => {
    assert.equal(unavailableFileLabel({ status: "failed", renewState: "deleted" }), "Đã hết hạn");
    assert.equal(unavailableFileLabel({ status: "done", renewState: null }), null);
    assert.equal(unavailableFileLabel({ status: "failed", renewState: null }), "Tải hỏng");
    assert.equal(unavailableFileLabel({ status: "failed", renewState: "gave_up" }), "Link hết hạn");
    assert.equal(unavailableFileLabel({ status: "removed", renewState: null }), "Đã xóa file khỏi kho");
    assert.equal(unavailableFileLabel({ status: "failed", renewState: "deleted" }, "vi"), "Đã hết hạn");
  });

  it("tiếng Anh", () => {
    assert.equal(unavailableFileLabel({ status: "failed", renewState: "deleted" }, "en"), "Expired");
    assert.equal(unavailableFileLabel({ status: "failed", renewState: null }, "en"), "Download failed");
    assert.equal(unavailableFileLabel({ status: "failed", renewState: "gave_up" }, "en"), "Link expired");
    assert.equal(unavailableFileLabel({ status: "brand_new", renewState: null } as never, "en"), "brand_new");
  });
});

describe("file mở được trong tab bằng trình xem của trình duyệt", () => {
  it("PDF, ảnh, văn bản, nhạc, video thì mở; SVG, Word, không rõ kiểu thì tải về", () => {
    for (const m of ["application/pdf", "image/jpeg", "text/plain; charset=utf-8", "audio/mpeg", "video/mp4"]) assert.equal(opensInBrowser(m), true, m);
    for (const m of ["image/svg+xml", "application/msword", "application/octet-stream", null]) assert.equal(opensInBrowser(m), false, String(m));
  });
});

describe("nhãn trạng thái hàng đợi + nhật ký kết nối", () => {
  it("bỏ trống ngôn ngữ = tiếng Việt (chỗ gọi cũ); mã lạ hiện nguyên mã", () => {
    assert.equal(outboxStatusLabel("sent"), "Đã gửi");
    assert.equal(outboxStatusLabel("sent", "en"), "Sent");
    assert.equal(outboxStatusLabel("weird", "en"), "weird");
    assert.deepEqual(eventKindInfo("closed", "en"), { label: "Disconnected", tone: "amber" });
    assert.deepEqual(eventKindInfo("closed"), { label: "Mất kết nối", tone: "amber" });
    assert.deepEqual(eventKindInfo("x", "en"), { label: "x", tone: "gray" });
  });
});
