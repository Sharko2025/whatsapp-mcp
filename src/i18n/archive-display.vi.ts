import type { en } from "./archive-display.en.js";

/** Bản tiếng Việt của archive-display.en.ts (câu như app WhatsApp tiếng Việt) */
export const vi = {
  you: "Bạn",
  someone: "Ai đó",
  listAnd: " và ",
  listComma: ", ",
  listMore_one: " và {count} người khác",
  listMore_other: " và {count} người khác",

  noticeCreated: "{actor} đã tạo nhóm",
  noticeCreatedNamed: "{actor} đã tạo nhóm {name}",
  noticeJoined: "{actor} đã tham gia",
  noticeAdded: "{actor} đã thêm {targets}",
  noticeRemoved: "{actor} đã xóa {targets}",
  noticeLeft: "{targets} đã rời nhóm",
  noticeJoinedByLink: "{targets} đã tham gia bằng liên kết mời",
  noticePromotedOne: "{targets} giờ là quản trị viên",
  noticePromotedMany: "{targets} giờ là quản trị viên",
  noticeDemotedOne: "{targets} không còn là quản trị viên",
  noticeDemotedMany: "{targets} không còn là quản trị viên",
  noticeSubject: "{actor} đã đổi tên nhóm thành {name}",
  noticeDescription: "{actor} đã đổi mô tả nhóm",
  noticeIcon: "{actor} đã đổi ảnh nhóm",
  noticeSettings: "{actor} đã đổi cài đặt nhóm",
  noticeSettingsValue: "{actor} đã đổi cài đặt nhóm: {value}",
  noticeGeneric: "Thông báo nhóm",

  quoteImage: "[Hình ảnh]",
  quoteSticker: "[Nhãn dán]",
  quoteGif: "[GIF]",
  quoteVideo: "[Video]",
  quoteAudio: "[Âm thanh]",
  quoteVoice: "[Tin nhắn thoại]",
  quoteDocument: "[Tài liệu]",
  quoteContact: "[Danh thiếp]",
  quoteLocation: "[Vị trí]",
  quotePoll: "[Bình chọn]",
  quoteMessage: "[Tin nhắn]",
  /** Đầu tin chưa trả lời (list_threads unreplied_only) của tin xem một lần */
  previewViewOnce: "[Xem một lần]",
} satisfies Record<keyof typeof en, string>;
