import { sessionT } from "../i18n/server-text.js";
/**
 * Cổng WhatsApp: mọi thứ daemon cần từ WhatsApp, không phụ thuộc Baileys. Bản thật (`baileys-connection.ts`) nối
 * Baileys; bản giả (`fake-whatsapp.ts`) chạy trong bộ nhớ cho test - cả daemon (listener -> kho -> hàng đợi gửi ->
 * gửi) chạy được trên bản giả mà không cần mạng hay số điện thoại.
 *
 * Tin / sự kiện đi qua cổng ở dạng JSON thuần của Baileys (WAMessage...), Buffer đổi thành base64 qua
 * `BufferJSON` - để ghi nguyên vào nhật ký và phát lại y như lúc nhận.
 */

/** Khóa một tin WhatsApp: hội thoại + id + của mình hay không (+ người gửi trong nhóm) */
export type WaKey = { remoteJid: string; id: string; fromMe: boolean; participant?: string | null };

export type WaLidMapping = { lid: string; pn: string };

/** Một liên hệ như WhatsApp gửi: `name` = tên lưu trong danh bạ điện thoại, `notify` = tên người đó tự đặt */
export type WaContact = { id: string; lid?: string | null; phoneNumber?: string | null; name?: string | null; notify?: string | null; verifiedName?: string | null; imgUrl?: string | null };

export type WaGroupParticipant = { id: string; phoneNumber?: string | null; lid?: string | null; admin?: "admin" | "superadmin" | null };
export type WaGroupMetadata = { id: string; subject?: string | null; desc?: string | null; participants?: WaGroupParticipant[]; size?: number | null; announce?: boolean | null; restrict?: boolean | null };

export type WaConnectionState = "connecting" | "open" | "closed";

/** Sự kiện cổng đẩy ra. `raw*` là JSON thuần (đã qua BufferJSON), ghi được vào nhật ký */
export type WaEvent =
  | { type: "connection"; state: WaConnectionState; closeCode?: number | null; closeReason?: string | null; loggedOut?: boolean }
  /** Tin mới (`notify`: nhận lúc đang nghe; `append`: tin điện thoại đẩy thêm, vd tin mình gửi từ điện thoại) */
  | { type: "messages"; messages: unknown[]; upsertType: "notify" | "append" }
  /** Một đợt lịch sử điện thoại gửi (lúc liên kết, hoặc lấy bù khi nối lại) */
  | { type: "history"; messages: unknown[]; contacts: WaContact[]; chats: unknown[]; lidPnMappings: WaLidMapping[]; isLatest: boolean; progress: number | null; syncType: number | null }
  /** Thay đổi trên tin đã có: sửa, xóa với mọi người, trạng thái */
  | { type: "message_updates"; updates: unknown[] }
  /** "Xóa ở phía tôi" (đồng bộ từ điện thoại) */
  | { type: "message_deletes"; keys: WaKey[] }
  | { type: "reactions"; reactions: Array<{ key: WaKey; reaction: unknown }> }
  | { type: "contacts"; contacts: WaContact[] }
  | { type: "groups"; groups: WaGroupMetadata[] }
  | { type: "group_participants"; groupId: string; author: string | null; participants: string[]; action: string }
  | { type: "lid_mappings"; mappings: WaLidMapping[] }
  /** Trạng thái hội thoại đổi trên điện thoại (đồng bộ trạng thái ứng dụng): đã đọc / đánh dấu chưa đọc / lưu trữ */
  | { type: "chats"; chats: WaChatState[] }
  /** Biên nhận "đã xem": `readBy` null = thiết bị của chính mình đọc (chat 1-1); nhóm kèm người xem */
  | { type: "read_marks"; marks: WaReadMark[] };

/**
 * Trạng thái một hội thoại theo WhatsApp. `unreadCount`: số tin chưa đọc (đợt lịch sử), hoặc 0 = vừa đọc / -1 = tự đánh
 * dấu chưa đọc (đồng bộ trạng thái ứng dụng). `lastMessageAt`: giây, tin cuối WhatsApp biết.
 */
export type WaChatState = { id: string; unreadCount?: number | null; archived?: boolean; markedAsUnread?: boolean; lastMessageAt?: number | null };
export type WaReadMark = { key: WaKey; readBy: string | null };

export type WaMention = string;

export type SendTextInput = {
  jid: string;
  text: string;
  /** Mã người được nhắc (chữ phải có "@<số>" tương ứng) */
  mentions?: WaMention[];
  /** Tin gốc (WAMessage JSON) khi trả lời */
  quoted?: unknown;
};

export type SendMediaInput = {
  jid: string;
  kind: "image" | "video" | "audio" | "document" | "sticker";
  filePath: string;
  fileName: string;
  mime: string;
  caption?: string;
  mentions?: WaMention[];
  quoted?: unknown;
};

/** Kết quả gửi: id tin WhatsApp cấp + tin đã gửi (JSON) để ghi luôn vào kho */
export type SendResult = { msgId: string | null; message: unknown | null };

export type MediaDownload = { stream: AsyncIterable<Uint8Array>; mime: string | null };

/** Một phiên WhatsApp đã liên kết. Tự nối lại khi rớt (trừ khi bị đăng xuất); mọi lệnh lỗi khi chưa nối */
export interface WhatsAppConnection {
  /** Mã của mình dạng số điện thoại (...@s.whatsapp.net) */
  readonly selfJid: string;
  readonly selfLid: string | null;
  readonly selfName: string | null;
  /**
   * Nghe sự kiện. Sự kiện tới khi CHƯA có ai nghe được giữ lại và giao cho người nghe đầu tiên: tin offline và lịch sử
   * tới ngay sau khi nối, trước khi listener kịp gắn - Baileys đã báo nhận nên bỏ là mất hẳn.
   */
  onEvent(handler: (e: WaEvent) => void): () => void;
  isOpen(): boolean;
  /** Lần nối lại đang hẹn (ISO) + lý do lần đóng gần nhất; null khi đang nối */
  retryInfo(): { retryAt: string | null; closeCode: number | null; closeReason: string | null };
  /** Nối lại ngay thay vì chờ giờ hẹn; false nếu không có lần nối lại nào đang hẹn */
  reconnectNow(): boolean;

  sendText(input: SendTextInput): Promise<SendResult>;
  sendMedia(input: SendMediaInput): Promise<SendResult>;
  /** Chuyển tiếp nguyên một tin (WAMessage JSON) sang hội thoại khác */
  forward(jid: string, message: unknown): Promise<SendResult>;
  /** Thả cảm xúc; chuỗi rỗng = gỡ */
  react(key: WaKey, emoji: string): Promise<void>;
  deleteForEveryone(key: WaKey): Promise<void>;
  /** Báo đã đọc (WhatsApp tự tôn trọng cài đặt "Thông báo đã xem" của tài khoản) */
  readMessages(keys: WaKey[]): Promise<void>;
  sendPresence(jid: string, presence: "composing" | "paused"): Promise<void>;
  downloadMedia(message: unknown): Promise<MediaDownload>;
  groupMetadata(jid: string): Promise<WaGroupMetadata>;
  profilePictureUrl(jid: string): Promise<string | null>;
  /** Số nào có dùng WhatsApp - DẤU HIỆU BỊ KHÓA NICK ĐÃ BIẾT: chỉ gọi qua vòng tra số có trần rất thấp */
  onWhatsApp(phones: string[]): Promise<Array<{ phone: string; jid: string | null; exists: boolean }>>;
  /** Cài đặt "Thông báo đã xem" của tài khoản: true = đang bật; null = không rõ */
  readReceiptsEnabled(): Promise<boolean | null>;
  /** Mã LID -> số điện thoại (nếu WhatsApp đã cho biết) */
  pnForLid(lid: string): Promise<string | null>;
  /** Đóng kết nối, GIỮ liên kết (chạy lại được bằng khóa đã lưu) */
  close(): void;
  /** Hủy liên kết thiết bị này trên WhatsApp (điện thoại thấy mất thiết bị) */
  logout(): Promise<void>;
}

/** Kết quả liên kết: số vừa liên kết (JID dạng số điện thoại, không có :thiết-bị) */
export type LinkedDevice = { selfJid: string };

export type LinkEvent =
  | { type: "qr"; qr: string; imageBase64: string }
  | { type: "pairing_code"; code: string }
  | { type: "linked" };

export class WhatsAppLoggedOutError extends Error {
  constructor(message = sessionT().t("loggedOut")) {
    super(message);
    this.name = "WhatsAppLoggedOutError";
  }
}

/** Mở phiên: bằng khóa đã lưu, hoặc liên kết mới (mã QR / mã ghép 8 ký tự) */
export interface WhatsAppConnector {
  /** Nối bằng khóa đã lưu trong `authFile`. Trả khi đã mở; lỗi WhatsAppLoggedOutError khi liên kết đã bị hủy */
  connect(opts: { authFile: string; keyHex: string; getMessage?: (key: WaKey) => unknown | undefined }): Promise<WhatsAppConnection>;
  /**
   * Liên kết thiết bị mới. `phone` (chỉ số, kèm mã nước) = dùng mã ghép thay QR. Liên kết xong thì lưu khóa vào
   * `authFile` (mã hóa) và trả số vừa liên kết - KHÔNG mở phiên: lịch sử WhatsApp gửi đúng MỘT lần ngay sau lần nối
   * đầu tiên, nên phải để caller chuyển khóa về chỗ của số rồi tự `connect` (listener gắn sẵn). `abort` hủy giữa
   * chừng (done trả null).
   */
  link(opts: { authFile: string; keyHex: string; phone?: string; onEvent: (e: LinkEvent) => void }): { done: Promise<LinkedDevice | null>; abort: () => void };
}
