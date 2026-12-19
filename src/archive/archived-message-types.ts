/** Kiểu dữ liệu chung của kho, độc lập với Baileys */

export type ThreadKind = "user" | "group";

/**
 * Tin vào kho bằng đường nào - để kho trung thực về độ phủ:
 * live = nghe trực tiếp; history_sync = lịch sử điện thoại gửi lúc liên kết / nối lại; journal_replay = chạy lại nhật ký;
 * import = nhập từ WhatsApp Desktop / file "Xuất đoạn chat"
 */
export type MessageSource = "live" | "history_sync" | "journal_replay" | "import";

export type AttachmentKind = "photo" | "video" | "file" | "voice" | "gif" | "sticker";

export type AttachmentDescriptor = {
  kind: AttachmentKind;
  /** Khóa của tệp trong tin (directPath của WhatsApp, hoặc "wa:<msgId>") - tải + giải mã bằng mediaKey trong raw_json */
  remoteUrl: string;
  fileName: string | null;
  declaredSize: number | null;
};

export type NormalizedMessage = {
  /** key.id của WhatsApp, khóa khử trùng */
  msgId: string;
  /** Không dùng với WhatsApp (luôn null), giữ cho mã dùng chung */
  cliMsgId: string | null;
  /** Mã hội thoại: số điện thoại@s.whatsapp.net (1-1, đã quy LID về số khi biết) hoặc ...@g.us (nhóm) */
  threadId: string;
  threadType: ThreadKind;
  senderId: string;
  /** pushName người gửi kèm tin */
  senderName: string | null;
  isSelf: boolean;
  /** text, image, video, gif, audio, voice, document, sticker, contact, location, poll, call, group_event, view_once, system */
  msgType: string;
  /** Chữ của tin (giữ dấu định dạng *đậm*...), caption, hoặc mô tả ngắn cho tin không có chữ */
  text: string;
  quoteMsgId: string | null;
  /** ISO UTC, giờ người ta bấm gửi (messageTimestamp) */
  sentAt: string;
  attachments: AttachmentDescriptor[];
  /** Phần hiển thị đã chuẩn hóa (`message-extras.ts`), null khi không có */
  extrasJson: string | null;
  /** Chữ thêm cho tìm kiếm (tiêu đề thẻ link, tên danh thiếp...) */
  searchExtra?: string;
  /** WAMessage gốc dạng JSON (Buffer thành base64) */
  rawJson: string;
};

export type NormalizedRecall = {
  /** msg_id của tin BỊ xóa với mọi người */
  msgId: string;
  threadId: string;
  recalledBy: string;
  recalledAt: string;
  rawJson: string;
};

export type NormalizedEdit = { msgId: string; threadId: string; text: string; editedAt: string };
