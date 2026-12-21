import type { en as archiveEn } from "./archive-display.en.js";
import { archiveDisplayCatalog, archiveDisplayT } from "./server-text.js";
import { LANGS, type Lang } from "../shared/i18n/lang.js";
import { localizeGroupNoticeText } from "./stored-text.js";

/**
 * Chữ KHO TỰ SINH lúc lưu tin (không phải chữ người gửi gõ): cuộc gọi ("Cuộc gọi thoại nhỡ", "... đến (1:23)"), vị trí
 * ("📍 Vị trí"), tin xem một lần, danh thiếp không tên, sự kiện không tên, nhãn tin trích dẫn ("[Nhãn dán]"), câu dự phòng
 * của thông báo nhóm.
 *
 * Cách lưu (quyết định 2026-12-21): cột `messages.text` GIỮ tiếng Việt làm chữ gốc (STORED_BODY_LANG), như mọi dòng đã có
 * - không migration, không viết lại dòng cũ, tìm "cuoc goi nho" vẫn ra như trước. Lúc ĐỌC, hàm dưới đây nhận ra chữ tự
 * sinh theo `msg_type` + mẫu câu (catalog archiveDisplay, cả hai ngôn ngữ) rồi dựng lại bằng ngôn ngữ người đọc: dashboard
 * theo yêu cầu, MCP tiếng Anh. Chữ người dùng (tên địa điểm, chú thích, tên danh thiếp, câu hỏi bình chọn) giữ nguyên.
 * Tìm kiếm: lúc ghi, chỉ mục FTS thêm bản tiếng Anh (`generatedSearchText`), nên tin mới tìm được bằng "missed call" lẫn
 * "cuộc gọi nhỡ"; dòng cũ chỉ có bản tiếng Việt trong chỉ mục cho tới khi được ghi lại (vd phát lại nhật ký gốc).
 *
 * Normalizer lấy chữ lưu từ chính catalog tiếng Việt (`storedBodyText`), nên chữ lưu và mẫu nhận dạng không thể lệch nhau.
 */
export const STORED_BODY_LANG: Lang = "vi";

type Key = keyof typeof archiveEn;

/** Chữ lưu (tiếng Việt) của một khóa - dùng ở normalizer */
export const storedBodyText = (key: Key, vars?: Record<string, string>): string => archiveDisplayT(STORED_BODY_LANG).td(key, vars);

/** Bảng ngược: chữ (của bất kỳ ngôn ngữ nào) → khóa, trong một nhóm khóa */
function reverse(keys: Key[]): Map<string, Key> {
  const out = new Map<string, Key>();
  for (const key of keys) for (const lang of LANGS) out.set(archiveDisplayCatalog[lang][key] as string, key);
  return out;
}
let tables: ReturnType<typeof buildTables> | null = null;
const buildTables = () => ({
  call: reverse(["callMissedVoice", "callMissedVideo", "callUnansweredVoice", "callUnansweredVideo", "callOutgoingVoice", "callOutgoingVideo", "callIncomingVoice", "callIncomingVideo"]),
  location: reverse(["bodyLocation", "bodyLiveLocation"]),
  viewOnce: reverse(["bodyViewOnce"]),
  contact: reverse(["bodyContactCard"]),
  event: reverse(["bodyEvent"]),
  quote: reverse(["quoteImage", "quoteSticker", "quoteGif", "quoteVideo", "quoteAudio", "quoteVoice", "quoteDocument", "quoteContact", "quoteLocation", "quotePoll", "quoteMessage"]),
});
const table = () => (tables ??= buildTables());

/** Thay phần sau `prefix` ở dòng đầu nếu nó là một chữ tự sinh đã biết */
function firstLine(text: string, prefix: string, known: Map<string, Key>, lang: Lang): string {
  const nl = text.indexOf("\n");
  const head = nl < 0 ? text : text.slice(0, nl);
  if (!head.startsWith(prefix)) return text;
  const key = known.get(head.slice(prefix.length));
  return key ? `${prefix}${archiveDisplayT(lang).td(key)}${nl < 0 ? "" : text.slice(nl)}` : text;
}

/**
 * Chữ đã lưu của một tin → ngôn ngữ người đọc (chỉ phần kho tự sinh; chữ khác giữ nguyên). `msgType` là cột
 * `messages.msg_type`; nhờ nó mà tin chữ thường có nội dung "Vị trí" không bị dịch.
 */
export function localizeGeneratedText(msgType: string, text: string, lang: Lang): string {
  if (!text) return text;
  const t = table();
  switch (msgType) {
    case "call": {
      // "Cuộc gọi thoại đến (1:23)": thời lượng giữ nguyên
      const m = /^(.*?)( \(\d+:\d{2}\))?$/s.exec(text);
      const key = m ? t.call.get(m[1]!) : undefined;
      return key ? `${archiveDisplayT(lang).td(key)}${m![2] ?? ""}` : text;
    }
    case "view_once": {
      const key = t.viewOnce.get(text);
      return key ? archiveDisplayT(lang).td(key) : text;
    }
    case "location":
      // "📍 <tên - địa chỉ | Vị trí | Vị trí trực tiếp>\n<link>\n<chú thích>": chỉ dịch khi không có tên / địa chỉ
      return firstLine(text, "📍 ", t.location, lang);
    case "contact":
      // Danh thiếp không tên: "👤 Danh thiếp" (mỗi dòng một danh thiếp)
      return text
        .split("\n")
        .map((line) => firstLine(line, "👤 ", t.contact, lang))
        .join("\n");
    case "text":
      // Sự kiện không tên: "📅 Sự kiện\n<mô tả>" (lưu như tin chữ)
      return firstLine(text, "📅 ", t.event, lang);
    case "group_event":
      return localizeGroupNoticeText(text, lang);
    default:
      return text;
  }
}

/** Chữ trích dẫn WhatsApp gửi kèm tin trả lời (extras.quote.text, dựng bằng plainTextOf): "[Nhãn dán]" → "[Sticker]" */
export function localizeQuoteText(text: string, lang: Lang): string {
  const key = table().quote.get(text.trim());
  return key ? archiveDisplayT(lang).td(key) : text;
}

/** Bản tiếng Anh của chữ tự sinh, thêm vào chỉ mục tìm kiếm lúc ghi (null khi không phải chữ tự sinh) */
export function generatedSearchText(msgType: string, text: string): string | null {
  const en = localizeGeneratedText(msgType, text, "en");
  return en !== text ? en : null;
}
