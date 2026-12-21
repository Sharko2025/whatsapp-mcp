import type { en } from "./layout.en";

/** Namespace "layout": bản tiếng Việt (giữ đúng chữ cũ của dashboard) */
export const vi = {
  navConversations: "Hội thoại",
  navConversationsShort: "Tin nhắn",
  navOutbox: "Hàng đợi gửi",
  navOutboxShort: "Hàng đợi",
  navOverview: "Tổng quan",
  navOverviewShort: "Tổng quan",
  presentationActive: "Đang trình chiếu - bấm để thoát",
  presentationIdle: "Chế độ trình chiếu: chỉ hiện vài hội thoại khi chia sẻ màn hình",
  noNumber: "Chưa có số",
  accountAria: "Tài khoản WhatsApp: {status}",
  killSwitchOn: "Khóa khẩn cấp đang BẬT - không tin nào được gửi",
  settings: "Cài đặt",
  backToMessages: "Về trang tin nhắn",

  accountInfo: "Thông tin tài khoản",
  data: "Dữ liệu",
  syncBackup: "Đồng bộ và sao lưu",
  manageData: "Quản lý dữ liệu",
  appearance: "Giao diện",
  themeLight: "Sáng",
  themeDark: "Tối",
  themeSystem: "Theo hệ thống",
  language: "Ngôn ngữ",
  signOut: "Đăng xuất",

  exitPresentationTitle: "Thoát chế độ trình chiếu?",
  exitPresentationBody: "Danh sách sẽ hiện lại mọi hội thoại. Nếu đang chia sẻ màn hình, người xem sẽ thấy hết.",
  exitPresentationConfirm: "Thoát trình chiếu",
  exitPresentationCancel: "Tiếp tục trình chiếu",
} satisfies Record<keyof typeof en, string>;
