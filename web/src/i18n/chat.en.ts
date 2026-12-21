/**
 * Namespace "chat" (dashboard, phần A): khung tin nhắn - bong bóng, file đính kèm, cửa sổ xem ảnh / video, thao tác trên
 * tin (trả lời, chuyển tiếp, cảm xúc, copy, xóa khỏi kho, chọn nhiều), hộp Chuyển tiếp. Tiếng Anh là nguồn của khóa;
 * tiếng Việt ở chat.vi.ts. Glossary: xem shared.en.ts.
 */
export const en = {
  // ---------- cảm xúc nhanh ----------
  reactLike: "Like",
  reactLove: "Love",
  reactHaha: "Haha",
  reactWow: "Wow",
  reactSad: "Sad",
  reactThanks: "Thanks",
  reactRemoveTitle: "Remove {label}",
  reactRemoveLabel: "Remove reaction {label}",
  reactAdd: "React with {label}",
  reactPick: "Choose a reaction",

  // ---------- thao tác trên tin ----------
  reply: "Reply",
  replyLabel: "Reply to this message",
  forward: "Forward",
  forwardLabel: "Forward this message",
  forwardButton: "Forward",
  notForwardable: "Notices, calls, view-once messages and imported messages can't be forwarded",
  more: "More",
  moreActions: "More actions",
  copyMessage: "Copy message",
  selectMessages: "Select messages",
  deleteFromArchive: "Delete from archive",
  selectThis: "Select this message",

  // ---------- thông báo ngắn / xác nhận xóa ----------
  noticeGone: "This message is no longer in the archive.",
  deleteFiles_one: " {count} attached file ({size}) will also be deleted from disk.",
  deleteFiles_other: " {count} attached files ({size}) will also be deleted from disk.",
  deleteOneTitle: "Delete this message from the archive?",
  deleteManyTitle: "Delete {count} messages from the archive?",
  deleteBody:
    "This only deletes it from the archive: WhatsApp on the phone, on computers and on the other side keeps it.{files} It can't be undone, and later syncs won't bring it back.",
  deletedNotice_one: "Deleted {count} message from the archive{freed}.",
  deletedNotice_other: "Deleted {count} messages from the archive{freed}.",
  deletedFreed: ", freed {size}",
  deleteFailed: "Couldn't delete: {error}",
  reactFailed: "Couldn't add the reaction: {error}",
  copied: "Message copied.",
  copyBlocked: "The browser doesn't allow copying.",

  // ---------- thanh chọn nhiều tin ----------
  selectedCount_one: "{count} message selected",
  selectedCount_other: "{count} messages selected",
  forwardOnlyHint: "The archive can only forward text, links and photos downloaded to the archive (not videos, files or stickers yet)",

  // ---------- trích dẫn / thu hồi ----------
  quoteUnknown: "Replying to a message",
  quoteMessage: "Message",
  quoteMissing: "The original message isn't in the archive",
  quoteJump: "Go to the original message",
  recalledNote: "This message was deleted",
  recalledReveal: "Show the content saved in the archive",
  recalledRevealLabel: "Show the deleted message's content",
  recalledShown: "Deleted",
  recalledAt: "Deleted for everyone at {time}",
  recalledHide: "Hide again",
  recalledHideLabel: "Hide the deleted message's content",

  // ---------- ảnh / video / file ----------
  kindPhoto: "Photo",
  kindGif: "GIF",
  kindVoice: "Voice message",
  viewPhoto: "View photo",
  viewVideo: "View video",
  openFullSize: "Open full-size photo in a new tab",
  openFullSizeShort: "Open full size in a new tab",
  openInNewTab: "Open in a new tab",
  viewInArchive: "View the file here",
  downloadFile: "Download file",
  qrOf: "QR code of {name}",
  openChat: "Open chat",
  contactCard: "Contact card",

  // ---------- file chưa xem được ----------
  expiredPhoto: "Photo expired",
  expiredVideo: "Video expired",
  expiredVoice: "Voice message expired",
  expiredFile: "File expired",
  expiredHint:
    "WhatsApp only keeps files on its servers for a while. This file expired before the archive could download it; click Try again to ask the phone to resend it (the phone must still have the file).",
  removedHint:
    "You deleted this file from the archive (Settings › Data management) to free up space. The message is kept, and WhatsApp still has the file.",
  relinking: "Requesting a new link",
  expiredOnServer: "File expired on the WhatsApp server",
  retryTitle: "Download the file again (ask the phone to resend it if it expired)",
  retrySending: "Sending...",
  expired: "Expired",
  nameExpired: "{name} · Expired",

  // ---------- cửa sổ xem ảnh / video ----------
  viewerLabel: "Photos and videos - {name}",
  previous: "Previous",
  next: "Next",
  rotate: "Rotate",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  toggleStrip: "Show / hide thumbnails",
  toggleStripLabel: "Show or hide thumbnails",
  copy: "Copy",
  goToMessage: "Go to message",
  imageCopied: "Photo copied",
  imageCopyBlocked: "The browser doesn't allow copying photos",

  // ---------- hộp Chuyển tiếp ----------
  tabRecent: "Recent",
  tabGroups: "Groups",
  tabContacts: "Contacts",
  forwardQueued: "Queued {what}for {targets} ({items}) in the outbox; the daemon sends them one by one.",
  forwardQueuedWhat_one: "{count} message ",
  forwardQueuedWhat_other: "{count} messages ",
  chatCount_one: "{count} chat",
  chatCount_other: "{count} chats",
  messageCount_one: "{count} message",
  messageCount_other: "{count} messages",
  forwardTitle: "Forward",
  forwardTitleMany: "Forward {count} messages",
  search: "Search...",
  chosen: "Selected: {count}/{max}",
  chosenShort: "Selected {count}/{max}",
  clear: "Clear",
  removeTarget: "Remove {name}",
  forwardMessage: "Forward message",
  forwardSkipped:
    "Forwarding {ok}/{all} messages; skipping {skipped} (videos, files, stickers, or photos not downloaded to the archive or deleted for everyone: the archive can't forward these yet).",
  notePlaceholder: "Type a message...",
  noteLabel: "Message to send with it",
  killSwitchOn: "Emergency stop is on: messages will wait in the outbox and won't be sent.",
  forwardTotal: "Will send {count} x {targets} chats = {total} messages",
  forwardTooMany: ", over the limit of {max} per batch: remove messages or chats.",
  forwardTotalEnd: ".",
  queuing: "Queuing...",
  photoToShare: "Photo to forward",
  targetsFull: "100 chats already selected",
  noChats: "No chats.",
} as const;
