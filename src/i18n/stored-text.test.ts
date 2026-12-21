import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { localizeGroupNoticeText, localizeStoredText } from "./stored-text.js";

describe("câu đã lưu → ngôn ngữ người đọc", () => {
  it("lỗi hàng đợi / thu hồi / cảm xúc do daemon ghi (tiếng Việt) hiện bằng tiếng Anh; tiếng Việt giữ nguyên", () => {
    const cases: Array<[string, string]> = [
      ["Quá hạn: chờ hơn 48 giờ so với giờ dự kiến, không gửi nữa.", "Overdue: waited more than 48 hours past the planned time, so it was not sent."],
      ["Gửi theo lô đang tắt (trần ngày = 0). Bật trong Cài đặt gửi nếu thật sự cần, để trần thấp.", "Batch sending is off (daily cap = 0). Turn it on in the send settings only if you really need it, with a low cap."],
      ["WhatsApp không cho xóa: Không còn tin này trong kho", "WhatsApp refused to delete it: This message is no longer in the archive"],
      ["Khóa khẩn cấp đang bật (không rõ lý do).", "Emergency stop is on (unknown reason)."],
      ["khóa trên dashboard", "locked on the dashboard"],
      ["Tiến trình dừng đột ngột (ghi bù lúc khởi động lại)", "The process stopped suddenly (recorded on restart)"],
    ];
    for (const [vi, en] of cases) {
      assert.equal(localizeStoredText(vi, "en"), en);
      assert.equal(localizeStoredText(vi, "vi"), vi);
      assert.equal(localizeStoredText(en, "vi"), vi, "bản tiếng Anh (sau khi đổi BACKEND_TEXT_LANG) đọc lại được tiếng Việt");
    }
  });

  it("dịch lồng nhau; chi tiết lỗi thô của WhatsApp / Baileys giữ nguyên trong câu đã dịch", () => {
    assert.equal(
      localizeStoredText("Lỗi khi gửi #12: Khóa khẩn cấp đang bật (khóa trên dashboard).", "en"),
      "Send #12 failed: Emergency stop is on (locked on the dashboard).",
    );
    assert.equal(localizeStoredText("Lỗi khi gửi #3: Connection Closed", "en"), "Send #3 failed: Connection Closed");
    assert.equal(
      localizeStoredText("Chưa kết nối được WhatsApp - tự thử lại sau 30 giây: WhatsApp từ chối kết nối (403): forbidden", "en"),
      "Can't connect to WhatsApp yet. Retrying in 30 seconds: WhatsApp refused the connection (403): forbidden",
    );
    assert.equal(localizeStoredText("Liên kết không thành công: Mã liên kết đã hết hạn - bấm tạo mã mới", "en"), "Linking failed: The link code has expired. Create a new one");
  });

  it("câu lạ (người dùng tự gõ, lỗi thô) và null giữ nguyên", () => {
    assert.equal(localizeStoredText("thử khóa", "en"), "thử khóa");
    assert.equal(localizeStoredText("Stream Errored (conflict)", "en"), "Stream Errored (conflict)");
    assert.equal(localizeStoredText(null, "en"), null);
  });

  it("thông báo nhóm cũ chỉ còn câu đã lưu (không có extras.notice): đổi câu, giữ tên", () => {
    assert.equal(localizeGroupNoticeText("Quế Văn Minh đã thêm Lư Văn Thoại", "en"), "Quế Văn Minh added Lư Văn Thoại");
    assert.equal(localizeGroupNoticeText("Quế Văn Minh đã thêm Lư Văn Thoại", "vi"), "Quế Văn Minh đã thêm Lư Văn Thoại");
    assert.equal(localizeGroupNoticeText("+84900000002, +84900000003 đã rời nhóm", "en"), "+84900000002, +84900000003 left");
    assert.equal(localizeGroupNoticeText("Lan và Minh giờ là quản trị viên", "en"), "Lan and Minh are now admins");
    assert.equal(localizeGroupNoticeText("Lan giờ là quản trị viên", "en"), "Lan is now an admin");
    assert.equal(localizeGroupNoticeText('Ai đó đã đổi tên nhóm thành "Mới"', "en"), 'Ai đó changed the group name to "Mới"');
    assert.equal(localizeGroupNoticeText("Thông báo nhóm", "en"), "Group notice");
    assert.equal(localizeGroupNoticeText("câu lạ", "en"), "câu lạ");
  });
});
