import type { en } from "./session.en.js";

/** Bản tiếng Việt của session.en.ts. Câu có trong DB / bộ nhớ daemon giữ NGUYÊN chữ cũ để dòng cũ còn dịch được. */
export const vi = {
  unknownAccount: "Không có số {id}",
  loginCooldown: "Vừa liên kết / mở phiên WhatsApp - đợi {seconds} giây nữa rồi thử lại (mở phiên dồn dập dễ bị WhatsApp nghi là máy)",
  qrExpired: "Mã QR đã hết hạn - bấm tạo mã mới",
  linkIncomplete: "Liên kết không hoàn tất",
  linkFailed: "Liên kết không thành công: {detail}",
  connectRetry: "Chưa kết nối được WhatsApp - tự thử lại sau {seconds} giây: {detail}",
  archiveStartFailed: "Đã liên kết nhưng không khởi động được khối lưu trữ: {detail}",
  unlinkedByWhatsApp: "WhatsApp đã hủy liên kết thiết bị này (gỡ trên điện thoại, hoặc điện thoại không mở WhatsApp ~14 ngày). Liên kết lại.",
  unlinked401: "WhatsApp báo thiết bị đã bị hủy liên kết (401)",

  linkCodeExpired: "Mã liên kết đã hết hạn - bấm tạo mã mới",
  linkFailedCode: "Liên kết không thành công ({code}): {detail}",
  connectionRefused: "WhatsApp từ chối kết nối ({code}): {detail}",
  notConnected: "WhatsApp chưa kết nối",
  deviceNotLinked: "Chưa liên kết thiết bị",
  loggedOut: "WhatsApp đã hủy liên kết thiết bị này - cần liên kết lại",
  linkedUnknownNumber: "Liên kết xong nhưng không biết là số nào",
  authDecryptFailed: "Không giải mã được khóa WhatsApp: CREDENTIALS_ENCRYPTION_KEY khác khóa lúc liên kết, hoặc file hỏng. Liên kết lại thiết bị.",

  eventDaemonStopped: "Tiến trình dừng đột ngột (ghi bù lúc khởi động lại)",
  eventSuspended: "Máy ngủ hoặc tiến trình bị treo (ghi bù khi chạy tiếp)",
  eventResumed: "Nghe tiếp sau khi máy thức",
  backfillNewSession: "Vừa liên kết lại thiết bị - lịch sử chỉ gồm những gì điện thoại chọn gửi; tin cũ hơn nhập từ WhatsApp Desktop hoặc file Xuất đoạn chat",
  backfillDisconnected: "Mất kết nối giữa đợt lịch sử",
  backfillStopped: "Dừng giữa đợt lịch sử",
} satisfies Record<keyof typeof en, string>;
