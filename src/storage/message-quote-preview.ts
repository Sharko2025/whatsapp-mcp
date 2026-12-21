import type { DatabaseSync } from "node:sqlite";
import type { QuoteRef } from "../archive/message-extras.js";
import { archiveDisplayT, BACKEND_TEXT_LANG } from "../i18n/server-text.js";
import type { en as archiveEn } from "../i18n/archive-display.en.js";
import type { Lang } from "../shared/i18n/lang.js";
import { localizeGeneratedText } from "../i18n/generated-message-text.js";

/**
 * Tin được trả lời, hiện trong ô trích dẫn như WhatsApp: tên người gửi + nội dung. `id` = số tin gốc trong kho
 * (bấm ô trích dẫn để nhảy tới); null khi tin gốc không có trong kho - khi đó nội dung lấy từ chính dữ liệu trích
 * dẫn WhatsApp gửi kèm tin trả lời.
 */
export type QuotePreview = { id: number | null; senderName: string | null; isSelf: boolean; text: string };

/** Nội dung gọn cho tin gốc không có chữ (ảnh, sticker...), như WhatsApp: loại tin → khóa trong namespace archiveDisplay */
const KIND_LABEL_KEY: Record<string, keyof typeof archiveEn> = {
  image: "quoteImage",
  sticker: "quoteSticker",
  gif: "quoteGif",
  video: "quoteVideo",
  audio: "quoteAudio",
  voice: "quoteVoice",
  document: "quoteDocument",
  contact: "quoteContact",
  location: "quoteLocation",
  poll: "quotePoll",
};

/** Nhãn gọn của một loại tin (null nếu loại này có chữ riêng) */
export function kindLabel(msgType: string, lang: Lang = BACKEND_TEXT_LANG): string | null {
  const key = KIND_LABEL_KEY[msgType];
  return key ? archiveDisplayT(lang).td(key) : null;
}

/** Từ dữ liệu trích dẫn WhatsApp gửi kèm (extras.quote) */
export function quotePreviewFromExtras(quote: QuoteRef | undefined, selfUid: string | null, lang: Lang = BACKEND_TEXT_LANG): QuotePreview | null {
  if (!quote) return null;
  return {
    id: null,
    senderName: null,
    isSelf: selfUid !== null && quote.senderId === selfUid,
    text: quote.text.trim() || archiveDisplayT(lang).t("quoteMessage"),
  };
}

/**
 * Tin gốc có trong kho: lấy số tin (để nhảy tới), tên theo danh bạ và nội dung trong kho.
 * Không có thì giữ bản dựng từ dữ liệu trích dẫn (tên người gửi theo danh bạ nếu biết).
 */
export function resolveQuotePreviews(
  db: DatabaseSync,
  messages: Array<{ threadId: string; quoteMsgId: string | null; quote: QuotePreview | null }>,
  lang: Lang = BACKEND_TEXT_LANG,
): void {
  const stmt = db.prepare(
    `SELECT m.id, m.is_self, m.msg_type, m.text, COALESCE(c.alias, m.sender_name, c.display_name) AS sender_name
     FROM messages m LEFT JOIN contacts c ON c.user_id = m.sender_id
     WHERE m.msg_id = ? AND m.thread_id = ?`,
  );
  for (const m of messages) {
    if (!m.quoteMsgId) continue;
    const o = stmt.get(m.quoteMsgId, m.threadId) as Record<string, unknown> | undefined;
    if (!o) continue;
    const own = localizeGeneratedText(String(o.msg_type), String(o.text ?? ""), lang).trim();
    m.quote = {
      id: Number(o.id),
      senderName: (o.sender_name as string | null) ?? m.quote?.senderName ?? null,
      isSelf: o.is_self === 1,
      text: own || kindLabel(String(o.msg_type), lang) || m.quote?.text || archiveDisplayT(lang).t("quoteMessage"),
    };
  }
}
