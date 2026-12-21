/**
 * Namespace "dashboardShared" (dashboard, phần A): chữ của web/src/shared/* (nút chung, nhãn trạng thái, giờ ở danh sách,
 * dòng xem trước tin cuối, tên trang trên tab trình duyệt, lỗi gọi API). Tiếng Anh là nguồn của khóa; tiếng Việt ở shared.vi.ts.
 *
 * Glossary: archive (kho) · MCP token (token MCP) · Read-only (Chỉ đọc) · Sending on (Mở gửi) · link a device (liên kết)
 * · Pause (Tạm dừng) · Restart (Khởi động lại) · conversations (Hội thoại) · Archived (Đã lưu trữ) · unread (chưa đọc)
 * · outbox (Hàng đợi gửi) · draft (nháp) · scheduled (hẹn giờ) · recall / delete for everyone (thu hồi) · reply (trả lời)
 * · forward (chuyển tiếp) · reaction (cảm xúc) · presentation mode (trình chiếu) · shared media (ảnh / file đã chia sẻ)
 * · emergency stop (khóa khẩn cấp).
 */
export const en = {
  // ---------- nút / chữ dùng chung ----------
  loading: "Loading...",
  retry: "Try again",
  cancel: "Cancel",
  delete: "Delete",
  close: "Close",
  closeEsc: "Close (Esc)",
  download: "Download",
  you: "You",
  unknownName: "(unknown name)",

  // ---------- nhãn loại hội thoại ----------
  kindGroup: "Group",
  kindDirect: "Direct",
  kindContact: "Contact",
  kindStranger: "Not a contact",

  // ---------- ô bí mật ----------
  secretHide: "Hide",
  secretShow: "Show",
  secretHideLabel: "Hide value",
  secretShowLabel: "Show value",

  // ---------- xem file Word ----------
  wordFrameTitle: "Word document",
  viewFile: "View file {name}",
  wordFile: "Word file",
  wordOpening: "Opening Word file...",
  wordUnreadable: "Can't read this file from the archive (damaged, or not a modern Word file). Download it and open it in Word.",

  // ---------- dải khóa khẩn cấp ----------
  killConfirmTitle: "Turn off the emergency stop?",
  killConfirmBody: "The daemon will resume sending the messages waiting in the outbox (including scheduled ones that are due).",
  killUnlock: "Turn off",
  killUnlocking: "Turning off...",
  killBanner: "▲ Emergency stop is ON - no messages are being sent",
  killReason: "Reason: {reason} · ",
  killSince: "Since {time}",

  // ---------- ô chọn có tìm ----------
  selectSearch: "Search...",
  selectSearchLabel: "Search the list",
  selectNoMatch: "No matching items.",

  // ---------- giờ ở danh sách hội thoại ----------
  listJustNow: "Just now",
  listMinutes: "{n}m",
  listHours: "{n}h",
  listDays: "{n}d",

  // ---------- dải ngày ----------
  today: "Today",
  yesterday: "Yesterday",
  /** Vạch giờ trong khung chat: "Today 21:03" / "Thursday, 12/03/2026 09:15" */
  daySeparator: "{day} {time}",

  // ---------- độ dài khoảng thời gian ----------
  durationUnderMinute: "under a minute",
  durationMinutes: "{m} min",
  durationHours: "{h} h {m} min",
  durationDays_one: "{count} day",
  durationDays_other: "{count} days",

  // ---------- xem trước tin cuối ----------
  previewYou: "You: ",
  previewPhoto: "Photo",
  previewVideo: "Video",
  previewGif: "GIF",
  previewSticker: "Sticker",
  previewVoice: "Voice message",
  previewFile: "File",
  previewRecalled: "This message was deleted",

  // ---------- trạng thái file ----------
  media_pending: "Waiting to download",
  media_downloading: "Downloading",
  media_done: "Downloaded",
  media_failed: "Download failed",
  media_too_large: "Too large, not downloaded",
  media_blocked_host: "File server blocked",
  media_removed: "File removed from the archive",
  fileExpired: "Expired",
  fileRelinking: "Requesting a new link",
  fileLinkExpired: "Link expired",

  // ---------- nguồn tin ----------
  source_live: "Live",
  source_history_sync: "History from phone",
  source_import: "Imported",
  source_journal_replay: "Journal replay",

  // ---------- trạng thái hàng đợi gửi ----------
  outbox_draft: "Draft",
  outbox_approved: "Waiting to send",
  outbox_sending: "Sending",
  outbox_sent: "Sent",
  outbox_failed: "Failed",
  outbox_cancelled: "Cancelled",
  outbox_rejected: "Rejected",
  createdBy_mcp: "Claude (MCP)",
  createdBy_cli: "Command line",
  createdBy_dashboard: "Dashboard",

  // ---------- nhật ký kết nối ----------
  event_login: "Log in",
  event_connected: "Connected",
  event_closed: "Disconnected",
  event_error: "Error",
  event_gave_up: "Gave up",
  event_stopped: "Stopped",

  // ---------- phiên WhatsApp ----------
  session_logged_out: "Logged out",
  session_qr_pending: "Waiting to link",
  session_logging_in: "Logging in",
  session_running: "Running",
  session_stopped: "Stopped",
  session_gave_up: "Disconnected, log in again",
  session_error: "Login error",
  sessionUnknown: "Session unknown",
  sessionListening: "Listening",
  sessionListenerLost: "Listener disconnected",
  listenerRetry: "WhatsApp closed the connection{why}, the archive reconnects at {time}",
  listenerRetryCode: " (code {code})",
  listenerRetryCodeReason: " (code {code} - {reason})",

  // ---------- tên trang trên tab trình duyệt ----------
  tabOutbox: "Outbox",
  tabOverview: "Overview",
  tabWhatsApp: "WhatsApp accounts",

  // ---------- lỗi gọi API ----------
  apiUnreachable: "Can't reach the server",
  apiNotSignedIn: "Not signed in",
  apiError: "Error {status}",
  unknownError: "Unknown error",
} as const;
