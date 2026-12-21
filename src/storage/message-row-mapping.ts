import type { DatabaseSync } from "node:sqlite";
import type { ThreadKind } from "../archive/archived-message-types.js";
import { parseExtras, type ContactCard, type LinkPreview, type MessageExtras, type PhotoAlbum, type VideoInfo } from "../archive/message-extras.js";
import { locateMentions } from "../archive/mention-names.js";
import { parseWhatsAppFormatting } from "../archive/whatsapp-text-format.js";
import { applyMentionNames, type MentionSource } from "./message-mention-display.js";
import { quotePreviewFromExtras, resolveQuotePreviews, type QuotePreview } from "./message-quote-preview.js";
import { reactionSummaries, type ReactionSummary } from "./message-reaction-store.js";
import type { TextStyleSpan } from "./message-text-styles.js";
import { createNoticeRenderer, type NoticeAvatar } from "./system-notice-display.js";
import { getMeta } from "./thread-directory-store.js";
import { BACKEND_TEXT_LANG } from "../i18n/server-text.js";
import type { Lang } from "../shared/i18n/lang.js";
import { localizeGroupNoticeText } from "../i18n/stored-text.js";
import { localizeGeneratedText, localizeQuoteText } from "../i18n/generated-message-text.js";

/**
 * Dựng một dòng tin để hiện (dùng chung cho đọc hội thoại, tìm kiếm, lọc): cột cần đọc, chuyển dòng SQL thành
 * `MessageRow` từ `extras_json` (phần hiển thị đã chuẩn hóa lúc ghi), rồi gắn đính kèm + cảm xúc.
 */
export type AttachmentRow = {
  id: number;
  kind: string;
  status: string;
  fileName: string | null;
  localPath: string | null;
  sizeBytes: number | null;
  mime: string | null;
  /** Giữ cho dashboard dùng chung với zalo-mcp: WhatsApp không có bước xin lại link, luôn false */
  renewPending: boolean;
  renewed: boolean;
  /** File đã hết hạn trên máy chủ WhatsApp (không tải được nữa) */
  expiredOnServer: boolean;
  /** sha256 nội dung file đã tải (null khi chưa tải) - dashboard gắn vào link để bộ nhớ đệm không lẫn */
  sha256: string | null;
};

export type MessageRow = {
  id: number;
  msgId: string;
  threadId: string;
  threadType: ThreadKind;
  senderId: string;
  senderName: string | null;
  senderAvatarUrl: string | null;
  isSelf: boolean;
  msgType: string;
  text: string;
  quoteMsgId: string | null;
  sentAt: string;
  recalledAt: string | null;
  /** Tin đã được người gửi sửa (giờ sửa lần cuối); chữ là bản mới nhất */
  editedAt: string | null;
  source: string;
  /** Định dạng chữ (*đậm*, _nghiêng_, ~gạch~, `mã`) và chỗ nhắc tên */
  textStyles: TextStyleSpan[];
  call: { missedIncoming: boolean } | null;
  album: PhotoAlbum | null;
  link: LinkPreview | null;
  contactCard: (ContactCard & { threadId: string | null }) | null;
  quote: QuotePreview | null;
  video: VideoInfo | null;
  noticeAvatars: NoticeAvatar[];
  noticePeople: number;
  reactions: ReactionSummary[];
  attachments: AttachmentRow[];
};

// Tên người gửi: tên trong danh bạ điện thoại trước, rồi tên kèm tin (pushName), rồi tên họ tự đặt đã biết
export const MESSAGE_COLUMNS = `m.id, m.msg_id, m.thread_id, m.thread_type, m.sender_id,
  COALESCE(c.alias, m.sender_name, c.display_name) AS sender_name, m.is_self,
  m.msg_type, m.text, m.quote_msg_id, m.sent_at, m.recalled_at, m.edited_at, m.source, c.avatar_url AS sender_avatar_url,
  m.extras_json`;
/** Avatar người gửi lấy từ danh bạ người */
export const SENDER_JOIN = "LEFT JOIN contacts c ON c.user_id = m.sender_id";

// Extras giữ tạm từ lúc đọc dòng SQL tới lúc dựng phần cần danh bạ (thông báo nhóm, trích dẫn, nhắc tên) trong
// `withAttachments` - không đưa vào MessageRow để khỏi lộ ra API
const extrasOf = new WeakMap<MessageRow, MessageExtras>();
const mentionSourceOf = new WeakMap<MessageRow, MentionSource>();
/** Chữ đã lưu (chưa bỏ dấu định dạng) - để dịch chữ kho tự sinh lúc đọc rồi dựng lại định dạng */
const storedTextOf = new WeakMap<MessageRow, string>();

/** Đặt chữ hiển thị từ chữ thô: bỏ dấu định dạng WhatsApp, cập nhật thẻ link và chỗ nhắc tên */
function setShownText(row: MessageRow, raw: string, extras: MessageExtras): void {
  const shown = parseWhatsAppFormatting(raw);
  row.text = shown.text;
  row.textStyles = shown.spans;
  if (row.link) row.link = { ...row.link, text: shown.text, textStyles: shown.spans };
  const mentions = locateMentions(shown.text, extras.mentions ?? []);
  if (mentions.length > 0) mentionSourceOf.set(row, { text: shown.text, spans: shown.spans, mentions });
  else mentionSourceOf.delete(row);
}

export function toMessageRow(r: Record<string, unknown>): MessageRow {
  const extras = parseExtras(r.extras_json);
  const raw = String(r.text ?? "");
  const row: MessageRow = {
    id: Number(r.id),
    msgId: String(r.msg_id),
    threadId: String(r.thread_id),
    threadType: r.thread_type as ThreadKind,
    senderId: String(r.sender_id),
    senderName: (r.sender_name as string | null) ?? null,
    senderAvatarUrl: (r.sender_avatar_url as string | null) ?? null,
    isSelf: r.is_self === 1,
    msgType: String(r.msg_type),
    text: "",
    quoteMsgId: (r.quote_msg_id as string | null) ?? null,
    sentAt: String(r.sent_at),
    recalledAt: (r.recalled_at as string | null) ?? null,
    editedAt: (r.edited_at as string | null) ?? null,
    source: String(r.source),
    textStyles: [],
    call: extras.call ? { missedIncoming: extras.call.missedIncoming } : null,
    album: extras.album ?? null,
    link: extras.link ? { ...extras.link, text: "", textStyles: [] } : null,
    contactCard: extras.contactCard ? { ...extras.contactCard, threadId: null } : null,
    quote: null,
    video: extras.video ?? null,
    noticeAvatars: [],
    noticePeople: 0,
    reactions: [],
    attachments: [],
  };
  extrasOf.set(row, extras);
  storedTextOf.set(row, raw);
  setShownText(row, raw, extras);
  return row;
}

/**
 * Ngôn ngữ của phần chữ dựng lúc đọc (thông báo nhóm, "Bạn" ở cảm xúc, nhãn trích dẫn): dashboard truyền theo yêu cầu,
 * MCP truyền MCP_LANG (tiếng Anh). Bỏ trống (test, tiện ích nội bộ) thì BACKEND_TEXT_LANG
 */
export type DisplayLang = { lang?: Lang };

/** Gắn đính kèm + cảm xúc cho các tin vừa đọc */
export function withAttachments(db: DatabaseSync, messages: MessageRow[], lang: Lang = BACKEND_TEXT_LANG): MessageRow[] {
  if (messages.length === 0) return messages;
  const selfUid = getMeta(db, "self_uid");
  const reactions = reactionSummaries(db, messages.map((m) => m.msgId), selfUid, lang);
  const noticeOf = createNoticeRenderer(db, lang);
  const userThread = db.prepare("SELECT 1 FROM threads WHERE thread_id = ? AND thread_type = 'user'");
  for (const m of messages) {
    m.reactions = reactions.get(m.msgId) ?? [];
    const extras = extrasOf.get(m) ?? {};
    // Thông báo nhóm: câu theo danh bạ hiện tại, tên in đậm
    const notice = extras.notice ? noticeOf(extras.notice) : null;
    if (notice) Object.assign(m, { text: notice.text, textStyles: notice.textStyles, noticeAvatars: notice.avatars, noticePeople: notice.people });
    // Dòng thông báo cũ không có dữ liệu để dựng lại: đổi câu đã lưu sang ngôn ngữ người đọc
    else if (m.msgType === "group_event") m.text = localizeGroupNoticeText(m.text, lang);
    else {
      // Chữ kho tự sinh lúc lưu (cuộc gọi, vị trí, xem một lần...) lưu tiếng Việt: dựng lại theo ngôn ngữ người đọc
      const stored = storedTextOf.get(m);
      const localized = stored === undefined ? stored : localizeGeneratedText(m.msgType, stored, lang);
      if (localized !== undefined && localized !== stored) setShownText(m, localized, extras);
    }
    m.quote = quotePreviewFromExtras(extras.quote ? { ...extras.quote, text: localizeQuoteText(extras.quote.text, lang) } : undefined, selfUid, lang);
    if (m.contactCard?.userId && userThread.get(m.contactCard.userId)) m.contactCard.threadId = m.contactCard.userId;
  }
  resolveQuotePreviews(db, messages, lang);
  applyMentionNames(db, messages, (m) => mentionSourceOf.get(m));
  const stmt = db.prepare(
    `SELECT id, msg_id, kind, status, file_name, local_path, size_bytes, mime, last_error, sha256
     FROM attachments WHERE msg_id = ? ORDER BY id`,
  );
  for (const m of messages) {
    m.attachments = (stmt.all(m.msgId) as Array<Record<string, unknown>>).map(toAttachmentRow);
  }
  return messages;
}

export function toAttachmentRow(a: Record<string, unknown>): AttachmentRow {
  return {
    id: Number(a.id),
    kind: String(a.kind),
    status: String(a.status),
    fileName: (a.file_name as string | null) ?? null,
    localPath: (a.local_path as string | null) ?? null,
    sizeBytes: a.size_bytes === null || a.size_bytes === undefined ? null : Number(a.size_bytes),
    mime: (a.mime as string | null) ?? null,
    renewPending: false,
    renewed: false,
    expiredOnServer: String(a.status) === "expired",
    sha256: (a.sha256 as string | null) ?? null,
  };
}
