/**
 * Namespace "composer" (dashboard, phần A): khung soạn tin - hàng công cụ, thanh định dạng, khay file chờ gửi, hẹn giờ,
 * dải trả lời, dòng trạng thái gửi, bong bóng tạm. Tiếng Anh là nguồn của khóa; tiếng Việt ở composer.vi.ts.
 * Glossary: xem shared.en.ts.
 */
export const en = {
  // ---------- hàng công cụ ----------
  sendPhotos: "Send photos",
  attachFile: "Attach file",
  chooseFiles: "Choose files",
  chooseFolder: "Choose folder",
  formatToggle: "Formatting (Ctrl + Shift + X)",
  scheduleThis: "Schedule this message",
  savingDraft: "Saving draft...",
  saveDraft: "Save draft: goes to the outbox, not sent",
  charCount: "{length}/{max} characters",

  // ---------- thanh định dạng ----------
  formatToolbar: "Message formatting",
  fmtBold: "Bold",
  fmtItalic: "Italic",
  fmtStrike: "Strikethrough",
  fmtClear: "Clear formatting",
  fmtBullet: "Bulleted list",
  fmtNumber: "Numbered list",
  fmtIndent: "Indent",
  fmtOutdent: "Outdent",
  fmtUndo: "Undo",
  fmtRedo: "Redo",
  fmtExpand: "Expand",

  // ---------- ô soạn ----------
  editorLabel: "Message text",
  placeholderFormat: "Press Ctrl + Shift + X to format your message",
  placeholder: "Type a message to {name}",
  sendNow: "Send now",
  sendNowTitle: "Send now (Enter) - Shift+Enter for a new line",
  killSwitchOn: "Emergency stop is on: messages stay in the outbox and are not sent.",
  mentionList: "Mention a member",
  mentionSearching: "Searching...",
  mentionNone: "No members found",

  // ---------- hẹn giờ ----------
  scheduleDate: "Date",
  scheduleTime: "Time",
  scheduleSubmit: "Schedule",
  scheduleZone: "Times are in the archive's time zone ({zone}).",
  scheduleMissing: "Choose both a date and a time.",

  // ---------- khay file ----------
  trayLabel: "Files waiting to send",
  trayPhotos_one: "{count} photo",
  trayPhotos_other: "{count} photos",
  trayFiles_one: "{count} file",
  trayFiles_other: "{count} files",
  removeThisFile: "Remove this file",
  removeFile: "Remove {name}",
  addPhoto: "Add photos",
  addFile: "Add files",
  uploadingOf: "Uploading {i}/{n}...",
  uploading: "Uploading...",

  // ---------- luật file ----------
  tooManyFiles: "You can send up to {max} files at a time.",
  noFileChosen: "No file chosen.",
  noExtension: "\"{name}\" has no file extension - it's needed to tell the file type.",
  emptyFile: "\"{name}\" is empty (0 bytes).",
  fileTooLarge: "\"{name}\" is too large (max {mb} MB).",
  notAPhoto: "\"{name}\" is not a photo - send it with Attach file.",
  folderEmpty: "The folder is empty, there are no files to send.",
  folderTooLarge: "The folder is too large (max {mb} MB).",
  folderZipName: "folder",

  // ---------- dải trả lời ----------
  replyingTo: "Replying to {name}",
  cancelReply: "Cancel reply",
  quotePhoto: "[Photo]",
  quoteVideo: "[Video]",
  quoteGif: "[GIF]",
  quoteSticker: "[Sticker]",
  quoteVoice: "[Voice message]",
  quoteMessage: "Message",

  // ---------- dòng trạng thái gửi ----------
  statusDraft: "Draft #{id} saved - approve it in the Outbox to send.",
  statusScheduled: "Scheduled for {time}.",
  statusWaitingLong: "Still waiting to send after 60 seconds - check the Outbox for the result.",
  statusWaiting: "Waiting to send...",
  statusSendingLong: "Still sending after 60 seconds - check the Outbox for the result.",
  statusSending: "Sending...",
  statusSent: "Sent at {time}.",
  statusFailed: "Failed to send: {error}",
  statusRejected: "Rejected: {error}",
  statusNoReason: "unknown reason",
  statusCancelled: "The message was cancelled.",
  openOutbox: "Open Outbox",
  hide: "Hide",

  // ---------- bong bóng tạm ----------
  pendingSending: "Sending",
  pendingFailed: "Couldn't send: {error}",
  pendingFailedDefault: "Couldn't send.",
  dismissFailed: "Dismiss unsent message",
} as const;
