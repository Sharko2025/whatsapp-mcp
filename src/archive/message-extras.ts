import type { TextStyleSpan } from "../storage/message-text-styles.js";

/**
 * Phần hiển thị của một tin, chuẩn hóa LÚC GHI từ tin gốc của WhatsApp (cột `messages.extras_json`).
 * Đọc ra (dashboard, MCP, tìm kiếm) chỉ dùng kiểu này, không bao giờ phải hiểu JSON gốc của Baileys.
 * Mọi trường đều tùy chọn: tin chữ thường không có extras.
 *
 * Dữ liệu này đến từ người khác: hàm `parseExtras` chỉ nhận đúng kiểu, bỏ mọi thứ lạ.
 */

/** Thẻ xem trước link (WhatsApp gửi kèm tin có link: tiêu đề, mô tả, ảnh nhỏ) */
export type LinkPreview = {
  url: string;
  /** Chữ của tin (đầy đủ) */
  text: string;
  /** Định dạng trên `text` (dựng lúc đọc) */
  textStyles: TextStyleSpan[];
  title: string | null;
  description: string | null;
  domain: string;
  thumbUrl: string | null;
  thumbAspect: number | null;
};

/** Ảnh / video thuộc một album (WhatsApp gửi nhiều ảnh cùng lúc) */
export type PhotoAlbum = { id: string; index: number; total: number; width: number | null; height: number | null };

/** Danh thiếp (vCard): `userId` = mã WhatsApp của người đó khi vCard có `waid` */
export type ContactCard = { userId: string; name: string; avatarUrl: string | null; phone: string | null; qrUrl: string | null };

export type VideoInfo = { durationMs: number | null; width: number | null; height: number | null };

/** Tin được trả lời, như WhatsApp gửi kèm (contextInfo): mã tin gốc, người gửi, chữ */
export type QuoteRef = { msgId: string; senderId: string | null; text: string };

export type CallInfo = { missedIncoming: boolean; video: boolean };

/** Thông báo nhóm. Câu dựng LẠI lúc đọc theo danh bạ hiện tại (`group-notice-text.ts`) */
export type GroupNoticeKind =
  | "created"
  | "added"
  | "removed"
  | "left"
  | "joined"
  | "promoted"
  | "demoted"
  | "subject"
  | "description"
  | "icon"
  | "settings"
  | "other";
export type GroupNotice = { kind: GroupNoticeKind; actorId: string | null; targetIds: string[]; value: string | null };

export type PollInfo = { question: string; options: string[]; selectableCount: number };
export type LocationInfo = { lat: number; lng: number; name: string | null; address: string | null };

/** Nhắc tên: WhatsApp gửi danh sách mã người được nhắc; chữ trong tin là "@<số>" */
export type MessageExtras = {
  mentions?: string[];
  link?: Omit<LinkPreview, "text" | "textStyles">;
  contactCard?: ContactCard;
  album?: PhotoAlbum;
  video?: VideoInfo;
  quote?: QuoteRef;
  call?: CallInfo;
  notice?: GroupNotice;
  poll?: PollInfo;
  location?: LocationInfo;
  /** Tin xem một lần: kho không lưu nội dung (WhatsApp không cho thiết bị liên kết xem) */
  viewOnce?: boolean;
  /** Tin chuyển tiếp */
  forwarded?: boolean;
};

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const pos = (v: unknown): number | null => {
  const n = num(v);
  return n !== null && n > 0 ? n : null;
};
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const strings = (v: unknown, max = 256): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length > 0).slice(0, max) : []);

/** Chỉ nhận https (ảnh xem trước của WhatsApp là data: base64 nhỏ, cũng nhận) */
function safeImageUrl(v: unknown): string | null {
  const s = str(v);
  if (!s) return null;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length < 200_000) return s;
  try {
    const u = new URL(s);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

const NOTICE_KINDS: ReadonlySet<string> = new Set<GroupNoticeKind>([
  "created",
  "added",
  "removed",
  "left",
  "joined",
  "promoted",
  "demoted",
  "subject",
  "description",
  "icon",
  "settings",
  "other",
]);

/** Đọc `extras_json` (chuỗi hoặc object). Sai kiểu ở đâu thì bỏ đúng phần đó. */
export function parseExtras(raw: unknown): MessageExtras {
  let j: unknown = raw;
  if (typeof raw === "string") {
    try {
      j = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  const o = obj(j);
  if (!o) return {};
  const out: MessageExtras = {};

  const mentions = strings(o.mentions);
  if (mentions.length) out.mentions = mentions;

  const link = obj(o.link);
  const url = str(link?.url);
  if (link && url && /^https?:\/\//i.test(url)) {
    let domain = "";
    try {
      domain = new URL(url).hostname;
    } catch {
      domain = "";
    }
    if (domain) {
      out.link = {
        url,
        title: str(link.title),
        description: str(link.description),
        domain,
        thumbUrl: safeImageUrl(link.thumbUrl),
        thumbAspect: pos(link.thumbAspect),
      };
    }
  }

  const card = obj(o.contactCard);
  if (card && str(card.name)) {
    out.contactCard = {
      userId: str(card.userId) ?? "",
      name: str(card.name)!,
      avatarUrl: safeImageUrl(card.avatarUrl),
      phone: str(card.phone) && /^[+\d][\d .()-]{5,}$/.test(String(card.phone)) ? String(card.phone) : null,
      qrUrl: null,
    };
  }

  const album = obj(o.album);
  if (album && str(album.id) && pos(album.total) && num(album.index) !== null) {
    out.album = { id: str(album.id)!, index: num(album.index)!, total: pos(album.total)!, width: pos(album.width), height: pos(album.height) };
  }

  const video = obj(o.video);
  if (video) out.video = { durationMs: pos(video.durationMs), width: pos(video.width), height: pos(video.height) };

  const quote = obj(o.quote);
  if (quote && str(quote.msgId)) out.quote = { msgId: str(quote.msgId)!, senderId: str(quote.senderId), text: typeof quote.text === "string" ? quote.text : "" };

  const call = obj(o.call);
  if (call) out.call = { missedIncoming: call.missedIncoming === true, video: call.video === true };

  const notice = obj(o.notice);
  if (notice && typeof notice.kind === "string" && NOTICE_KINDS.has(notice.kind)) {
    out.notice = { kind: notice.kind as GroupNoticeKind, actorId: str(notice.actorId), targetIds: strings(notice.targetIds), value: typeof notice.value === "string" ? notice.value : null };
  }

  const poll = obj(o.poll);
  if (poll && str(poll.question)) out.poll = { question: str(poll.question)!, options: strings(poll.options, 32), selectableCount: Math.max(0, num(poll.selectableCount) ?? 0) };

  const loc = obj(o.location);
  if (loc && num(loc.lat) !== null && num(loc.lng) !== null) out.location = { lat: num(loc.lat)!, lng: num(loc.lng)!, name: str(loc.name), address: str(loc.address) };

  if (o.viewOnce === true) out.viewOnce = true;
  if (o.forwarded === true) out.forwarded = true;
  return out;
}

/** Ghi extras gọn: object rỗng thành null (tin chữ thường không tốn chỗ) */
export function serializeExtras(e: MessageExtras): string | null {
  const clean = Object.fromEntries(Object.entries(e).filter(([, v]) => v !== undefined));
  return Object.keys(clean).length ? JSON.stringify(clean) : null;
}
