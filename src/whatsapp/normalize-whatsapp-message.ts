import type { AttachmentDescriptor, NormalizedEdit, NormalizedMessage, NormalizedRecall, ThreadKind } from "../archive/archived-message-types.js";
import { serializeExtras, type GroupNotice, type GroupNoticeKind, type MessageExtras } from "../archive/message-extras.js";
import type { ReactionInput } from "../storage/message-reaction-store.js";
import { storedBodyText as V } from "../i18n/generated-message-text.js";
import { bareJid, isGroupJid, isIgnoredJid, isLidJid, jidUser, type JidResolver } from "./jid.js";

/**
 * Chuẩn hóa MỘT tin WhatsApp (WAMessage của Baileys, dạng JSON) thành thứ kho ghi được. Hàm thuần: không gọi mạng,
 * không đọc DB - chạy y hệt khi nghe trực tiếp, khi nhận đợt lịch sử và khi phát lại nhật ký.
 *
 * Một WAMessage có thể là: tin thường, lệnh xóa với mọi người (protocolMessage REVOKE), bản sửa (MESSAGE_EDIT), cảm xúc
 * (reactionMessage), thông báo hệ thống (messageStubType: thông báo nhóm, cuộc gọi nhỡ) - hoặc thứ không phải tin (khóa
 * mã hóa, đồng bộ trạng thái) thì bỏ.
 *
 * Chữ kho tự sinh (cuộc gọi, "📍 Vị trí", tin xem một lần, nhãn trích dẫn "[Nhãn dán]", câu dự phòng của thông báo
 * nhóm...) được LƯU bằng tiếng Việt, lấy từ catalog archiveDisplay qua `V(key)`, rồi dựng lại bằng ngôn ngữ người đọc
 * lúc đọc - xem src/i18n/generated-message-text.ts. Đừng viết cứng chữ mới ở đây: thêm khóa vào catalog trước.
 */
export type NormalizeContext = {
  /** Mã của mình dạng số điện thoại */
  selfJid: string;
  selfLid: string | null;
  /** Đổi mã về dạng kho dùng (LID -> số khi biết) */
  resolve: JidResolver;
};

export type NormalizedWaEvent =
  | { kind: "message"; message: NormalizedMessage }
  | { kind: "recall"; recall: NormalizedRecall }
  | { kind: "edit"; edit: NormalizedEdit }
  | { kind: "reaction"; reaction: ReactionInput }
  | { kind: "skip"; reason: string };

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);

/** messageTimestamp: số giây, chuỗi số, hoặc Long ({low, high}) khi qua JSON */
export function timestampSeconds(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && /^\d+$/.test(v)) return Number(v);
  const o = obj(v);
  if (o && typeof o.low === "number") return (o.low >>> 0) + (typeof o.high === "number" ? o.high : 0) * 2 ** 32;
  return null;
}

const toIso = (seconds: number) => new Date(seconds * 1000).toISOString();

/** Số (Long / chuỗi / số) -> number; dùng cho kích thước file, thời lượng */
function asNumber(v: unknown): number | null {
  const n = timestampSeconds(v);
  return n !== null && n >= 0 ? n : null;
}

// Mã messageStubType của WhatsApp (proto WebMessageInfo.StubType) - ghi cứng để hàm chuẩn hóa không phụ thuộc Baileys
const STUB = {
  REVOKE: 1,
  CIPHERTEXT: 2,
  GROUP_CREATE: 20,
  GROUP_CHANGE_SUBJECT: 21,
  GROUP_CHANGE_ICON: 22,
  GROUP_CHANGE_INVITE_LINK: 23,
  GROUP_CHANGE_DESCRIPTION: 24,
  GROUP_CHANGE_RESTRICT: 25,
  GROUP_CHANGE_ANNOUNCE: 26,
  GROUP_PARTICIPANT_ADD: 27,
  GROUP_PARTICIPANT_REMOVE: 28,
  GROUP_PARTICIPANT_PROMOTE: 29,
  GROUP_PARTICIPANT_DEMOTE: 30,
  GROUP_PARTICIPANT_INVITE: 31,
  GROUP_PARTICIPANT_LEAVE: 32,
  CALL_MISSED_VOICE: 40,
  CALL_MISSED_VIDEO: 41,
  CALL_MISSED_GROUP_VOICE: 45,
  CALL_MISSED_GROUP_VIDEO: 46,
  GROUP_PARTICIPANT_ADD_REQUEST_JOIN: 71,
  GROUP_PARTICIPANT_ACCEPT: 140,
} as const;

const STUB_NOTICE: Record<number, GroupNoticeKind> = {
  [STUB.GROUP_CREATE]: "created",
  [STUB.GROUP_CHANGE_SUBJECT]: "subject",
  [STUB.GROUP_CHANGE_ICON]: "icon",
  [STUB.GROUP_CHANGE_DESCRIPTION]: "description",
  [STUB.GROUP_CHANGE_INVITE_LINK]: "settings",
  [STUB.GROUP_CHANGE_RESTRICT]: "settings",
  [STUB.GROUP_CHANGE_ANNOUNCE]: "settings",
  [STUB.GROUP_PARTICIPANT_ADD]: "added",
  [STUB.GROUP_PARTICIPANT_REMOVE]: "removed",
  [STUB.GROUP_PARTICIPANT_PROMOTE]: "promoted",
  [STUB.GROUP_PARTICIPANT_DEMOTE]: "demoted",
  [STUB.GROUP_PARTICIPANT_INVITE]: "joined",
  [STUB.GROUP_PARTICIPANT_LEAVE]: "left",
  [STUB.GROUP_PARTICIPANT_ADD_REQUEST_JOIN]: "joined",
  [STUB.GROUP_PARTICIPANT_ACCEPT]: "joined",
};

const PROTOCOL = { REVOKE: 0, MESSAGE_EDIT: 14 } as const;

/**
 * Mã enum protobuf. Baileys có lúc đưa SỐ (đối tượng thường), có lúc đưa TÊN: tin dạng proto (lịch sử, tin tới) qua
 * JSON.stringify gọi toJSON của protobufjs, enum thành tên ("REVOKE", "MESSAGE_EDIT") và Long thành chuỗi. Nhận cả hai.
 * Tên lạ (vd "E2E_ENCRYPTED") = -1: có mã nhưng kho không cần.
 */
export function enumCode(v: unknown, names: Readonly<Record<string, number>>): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v) return names[v] ?? (/^\d+$/.test(v) ? Number(v) : -1);
  return null;
}

/** Lớp bọc WhatsApp đặt quanh nội dung thật (tin tự hủy, xem một lần, tài liệu có chú thích, bản sửa...) */
const WRAPPERS = [
  "ephemeralMessage",
  "viewOnceMessage",
  "viewOnceMessageV2",
  "viewOnceMessageV2Extension",
  "documentWithCaptionMessage",
  "editedMessage",
  "associatedChildMessage",
  "groupStatusMessage",
  "groupStatusMessageV2",
  "deviceSentMessage",
] as const;
const VIEW_ONCE = new Set(["viewOnceMessage", "viewOnceMessageV2", "viewOnceMessageV2Extension"]);

function unwrap(message: Obj | null): { content: Obj | null; viewOnce: boolean } {
  let content = message;
  let viewOnce = false;
  for (let i = 0; i < 6 && content; i++) {
    const w = WRAPPERS.find((k) => obj(content![k]));
    if (!w) break;
    if (VIEW_ONCE.has(w)) viewOnce = true;
    content = obj(obj(content[w])!.message);
  }
  // Ảnh / video "xem một lần" kiểu mới: cờ nằm ngay trên tin ảnh / video
  for (const k of ["imageMessage", "videoMessage", "audioMessage"]) if (obj(content?.[k])?.viewOnce === true) viewOnce = true;
  return { content, viewOnce };
}

/** Loại nội dung như Baileys `getContentType`: khóa đầu tiên là "conversation" hoặc chứa "Message" (bỏ khóa mã hóa nhóm) */
function contentType(content: Obj): string | null {
  return (
    Object.keys(content).find(
      (k) => (k === "conversation" || k.includes("Message") || k === "callLogMesssage") && k !== "senderKeyDistributionMessage" && content[k] != null,
    ) ?? null
  );
}

/** Chữ hiện được của một nội dung (dùng cho trích dẫn và bản sửa) */
export function plainTextOf(content: Obj | null): string {
  if (!content) return "";
  const { content: c } = unwrap(content);
  if (!c) return "";
  if (typeof c.conversation === "string") return c.conversation;
  for (const k of ["extendedTextMessage", "imageMessage", "videoMessage", "documentMessage"]) {
    const m = obj(c[k]);
    if (m) return str(m.text) ?? str(m.caption) ?? (k === "documentMessage" ? (str(m.fileName) ?? "") : "");
  }
  const poll = obj(c.pollCreationMessage) ?? obj(c.pollCreationMessageV2) ?? obj(c.pollCreationMessageV3);
  if (poll) return `📊 ${str(poll.name) ?? ""}`;
  if (obj(c.stickerMessage)) return V("quoteSticker");
  if (obj(c.audioMessage)) return V(obj(c.audioMessage)!.ptt ? "quoteVoice" : "quoteAudio");
  if (obj(c.contactMessage)) return `👤 ${str(obj(c.contactMessage)!.displayName) ?? ""}`;
  if (obj(c.locationMessage) || obj(c.liveLocationMessage)) return V("quoteLocation");
  return "";
}

/** Danh thiếp vCard: tên, số điện thoại, mã WhatsApp (waid) */
export function parseVcard(vcard: string | null, displayName: string | null): MessageExtras["contactCard"] | undefined {
  const name = displayName ?? (vcard ? /^FN[^:]*:(.+)$/m.exec(vcard)?.[1]?.trim() : null) ?? null;
  if (!name) return undefined;
  const tel = vcard ? /^(?:item\d+\.)?TEL[^:]*:(.+)$/m.exec(vcard) : null;
  const waid = vcard ? /waid=(\d+)/.exec(vcard)?.[1] : undefined;
  return { userId: waid ? `${waid}@s.whatsapp.net` : "", name, avatarUrl: null, phone: tel?.[1]?.trim() ?? null, qrUrl: null };
}

const mapsUrl = (lat: number, lng: number) => `https://maps.google.com/?q=${lat},${lng}`;

/**
 * Chữ nhắc tên trong tin là "@<số>" theo mã người gửi dùng (có thể là số LID). Kho lưu mã đã quy về số điện thoại,
 * nên đổi luôn chữ "@<số LID>" thành "@<số điện thoại>" để hiển thị tìm đúng người.
 */
function rewriteMentionTokens(text: string, original: string[], resolved: string[]): string {
  let out = text;
  original.forEach((jid, i) => {
    const from = jidUser(jid);
    const to = jidUser(resolved[i]!);
    if (from !== to) out = out.replace(new RegExp(`@${from}(?!\\d)`, "g"), `@${to}`);
  });
  return out;
}

export function normalizeWhatsAppMessage(raw: unknown, ctx: NormalizeContext): NormalizedWaEvent {
  const m = obj(raw);
  const key = obj(m?.key);
  const msgId = str(key?.id);
  const remote = str(key?.remoteJid);
  if (!m || !key || !msgId || !remote) return { kind: "skip", reason: "thiếu key" };
  if (isIgnoredJid(remote)) return { kind: "skip", reason: "không phải hội thoại (trạng thái / kênh / danh sách phát)" };

  const fromMe = key.fromMe === true;
  const group = isGroupJid(remote);
  const threadType: ThreadKind = group ? "group" : "user";
  // 1-1 qua LID: WhatsApp kèm số điện thoại ở remoteJidAlt khi biết
  const threadId = group ? bareJid(remote) : ctx.resolve(isLidJid(remote) && str(key.remoteJidAlt) ? str(key.remoteJidAlt)! : remote);
  const self = bareJid(ctx.selfJid);
  const rawSender = group ? (str(key.participantAlt) ?? str(key.participant) ?? str(m.participant)) : null;
  const senderId = fromMe ? self : group ? (rawSender ? ctx.resolve(rawSender) : threadId) : threadId;
  const seconds = timestampSeconds(m.messageTimestamp);
  if (seconds === null) return { kind: "skip", reason: "thiếu messageTimestamp" };
  const sentAt = toIso(seconds);
  const pushName = fromMe ? null : str(m.pushName);
  const rawJson = JSON.stringify(raw);

  const base = { msgId, cliMsgId: null, threadId, threadType, senderId, senderName: pushName, isSelf: fromMe, quoteMsgId: null as string | null, sentAt, attachments: [] as AttachmentDescriptor[], rawJson };

  // Tin hệ thống (không có nội dung): thông báo nhóm, cuộc gọi nhỡ, tin đã bị xóa
  const stub = enumCode(m.messageStubType, STUB);
  const params = Array.isArray(m.messageStubParameters) ? m.messageStubParameters.filter((p): p is string => typeof p === "string") : [];
  if (stub !== null && !obj(m.message)) {
    if (stub === STUB.REVOKE) return { kind: "recall", recall: { msgId, threadId, recalledBy: senderId, recalledAt: sentAt, rawJson } };
    if (stub === STUB.CIPHERTEXT) return { kind: "skip", reason: "chưa giải mã được (Baileys sẽ xin gửi lại)" };
    if (stub === STUB.CALL_MISSED_VOICE || stub === STUB.CALL_MISSED_VIDEO || stub === STUB.CALL_MISSED_GROUP_VOICE || stub === STUB.CALL_MISSED_GROUP_VIDEO) {
      const video = stub === STUB.CALL_MISSED_VIDEO || stub === STUB.CALL_MISSED_GROUP_VIDEO;
      const extras: MessageExtras = { call: { missedIncoming: !fromMe, video } };
      return { kind: "message", message: { ...base, msgType: "call", text: V(fromMe ? (video ? "callUnansweredVideo" : "callUnansweredVoice") : video ? "callMissedVideo" : "callMissedVoice"), extrasJson: serializeExtras(extras) } };
    }
    const noticeKind = STUB_NOTICE[stub];
    if (noticeKind && group) {
      const actor = rawSender ? ctx.resolve(rawSender) : fromMe ? self : null;
      const valueKinds: GroupNoticeKind[] = ["subject", "created", "description", "settings"];
      const value = valueKinds.includes(noticeKind) ? (params[0] ?? null) : null;
      const targets = valueKinds.includes(noticeKind) ? [] : params.map((p) => ctx.resolve(participantIdFromParam(p)));
      const notice: GroupNotice = { kind: noticeKind, actorId: actor, targetIds: targets, value };
      return { kind: "message", message: { ...base, senderId: actor ?? senderId, msgType: "group_event", text: noticeFallbackText(notice), extrasJson: serializeExtras({ notice }) } };
    }
    return { kind: "skip", reason: `tin hệ thống ${stub}` };
  }

  const { content, viewOnce } = unwrap(obj(m.message));
  if (!content) return { kind: "skip", reason: "không có nội dung" };
  const type = contentType(content);
  if (!type) return { kind: "skip", reason: "không có nội dung" };
  const body = obj(content[type]) ?? {};

  // Vỏ mã hóa riêng (bản sửa, cập nhật sự kiện… kiểu mới): Baileys giải mã rồi báo phần thật qua messages.update
  if (type === "secretEncryptedMessage") return { kind: "skip", reason: "vỏ mã hóa riêng (nội dung tới qua messages.update)" };
  // Lệnh trên tin khác: xóa với mọi người, sửa
  if (type === "protocolMessage") {
    const target = obj(body.key);
    const targetId = str(target?.id);
    const protocolType = enumCode(body.type, PROTOCOL);
    if (protocolType === PROTOCOL.REVOKE && targetId) {
      return { kind: "recall", recall: { msgId: targetId, threadId, recalledBy: senderId, recalledAt: sentAt, rawJson } };
    }
    if (protocolType === PROTOCOL.MESSAGE_EDIT && targetId) {
      const editedAtSec = timestampSeconds(body.timestampMs) !== null ? timestampSeconds(body.timestampMs)! / 1000 : seconds;
      return { kind: "edit", edit: { msgId: targetId, threadId, text: plainTextOf(obj(body.editedMessage)), editedAt: toIso(editedAtSec) } };
    }
    return { kind: "skip", reason: "protocolMessage khác" };
  }
  if (type === "reactionMessage") {
    const target = obj(body.key);
    const targetId = str(target?.id);
    if (!targetId) return { kind: "skip", reason: "cảm xúc thiếu tin đích" };
    const ms = asNumber(body.senderTimestampMs);
    return {
      kind: "reaction",
      reaction: { actionId: msgId, targetMsgIds: [targetId], reactorId: senderId, icon: typeof body.text === "string" ? body.text : "", reactedAt: ms ? new Date(ms).toISOString() : sentAt, threadId, threadType },
    };
  }
  if (type === "pollUpdateMessage" || type === "messageHistoryBundle" || type === "keepInChatMessage" || type === "pinInChatMessage") {
    return { kind: "skip", reason: type };
  }

  // Ngữ cảnh: trả lời tin nào, nhắc ai, có phải chuyển tiếp
  const context = obj(body.contextInfo) ?? {};
  const extras: MessageExtras = {};
  const quotedId = str(context.stanzaId);
  if (quotedId) {
    base.quoteMsgId = quotedId;
    const qp = str(context.participant) ?? str(context.remoteJid);
    extras.quote = { msgId: quotedId, senderId: qp ? ctx.resolve(qp) : null, text: plainTextOf(obj(context.quotedMessage)) };
  }
  const mentionedRaw = Array.isArray(context.mentionedJid) ? context.mentionedJid.filter((j): j is string => typeof j === "string") : [];
  const mentioned = mentionedRaw.map((j) => ctx.resolve(j));
  if (mentioned.length) extras.mentions = mentioned;
  if (context.isForwarded === true) extras.forwarded = true;
  const fix = (t: string) => (mentionedRaw.length ? rewriteMentionTokens(t, mentionedRaw, mentioned) : t);

  const msg = (msgType: string, text: string, more: Partial<NormalizedMessage> = {}): NormalizedWaEvent => ({
    kind: "message",
    message: { ...base, msgType, text: fix(text), extrasJson: serializeExtras(extras), ...more },
  });
  const file = (kind: AttachmentDescriptor["kind"], fileName: string | null): AttachmentDescriptor => ({
    kind,
    remoteUrl: str(body.directPath) ?? `wa:${msgId}`,
    fileName,
    declaredSize: asNumber(body.fileLength),
  });

  if (viewOnce) {
    // WhatsApp không cho thiết bị liên kết mở tin xem một lần: chỉ ghi là có
    extras.viewOnce = true;
    return msg("view_once", V("bodyViewOnce"));
  }

  switch (type) {
    case "conversation":
      return msg("text", typeof content.conversation === "string" ? content.conversation : "");
    case "extendedTextMessage": {
      const text = str(body.text) ?? "";
      const url = str(body.matchedText) ?? str(body.canonicalUrl);
      if (url && (str(body.title) || str(body.description))) {
        const thumb = typeof body.jpegThumbnail === "string" ? `data:image/jpeg;base64,${body.jpegThumbnail}` : null;
        const w = asNumber(body.thumbnailWidth);
        const h = asNumber(body.thumbnailHeight);
        extras.link = { url: /^https?:\/\//i.test(url) ? url : `https://${url}`, title: str(body.title), description: str(body.description), domain: "", thumbUrl: thumb, thumbAspect: w && h ? w / h : null };
        try {
          extras.link.domain = new URL(extras.link.url).hostname;
        } catch {
          delete extras.link;
        }
      }
      return msg("text", text, { searchExtra: [str(body.title), str(body.description)].filter(Boolean).join(" ") || undefined });
    }
    case "imageMessage":
      return msg("image", str(body.caption) ?? "", { attachments: [file("photo", null)] });
    case "videoMessage": {
      const gif = body.gifPlayback === true;
      extras.video = { durationMs: (asNumber(body.seconds) ?? 0) * 1000 || null, width: asNumber(body.width), height: asNumber(body.height) };
      return msg(gif ? "gif" : "video", str(body.caption) ?? "", { attachments: [file(gif ? "gif" : "video", null)] });
    }
    case "ptvMessage":
      extras.video = { durationMs: (asNumber(body.seconds) ?? 0) * 1000 || null, width: asNumber(body.width), height: asNumber(body.height) };
      return msg("video", "", { attachments: [file("video", null)] });
    case "audioMessage":
      return msg(body.ptt === true ? "voice" : "audio", "", { attachments: [file("voice", null)] });
    case "documentMessage": {
      const name = str(body.fileName) ?? str(body.title);
      return msg("document", str(body.caption) ?? "", { attachments: [file("file", name)] });
    }
    case "stickerMessage":
      return msg("sticker", "", { attachments: [file("sticker", null)] });
    case "contactMessage": {
      const card = parseVcard(str(body.vcard), str(body.displayName));
      if (card) extras.contactCard = card;
      return msg("contact", `👤 ${card?.name ?? str(body.displayName) ?? V("bodyContactCard")}${card?.phone ? ` (${card.phone})` : ""}`, { searchExtra: card?.phone ?? undefined });
    }
    case "contactsArrayMessage": {
      const list = Array.isArray(body.contacts) ? body.contacts.map((c) => obj(c)).filter((c): c is Obj => !!c) : [];
      const cards = list.map((c) => parseVcard(str(c.vcard), str(c.displayName))).filter((c): c is NonNullable<typeof c> => !!c);
      if (cards[0]) extras.contactCard = cards[0];
      return msg("contact", cards.map((c) => `👤 ${c.name}${c.phone ? ` (${c.phone})` : ""}`).join("\n") || `👤 ${V("bodyContactCard")}`);
    }
    case "locationMessage":
    case "liveLocationMessage": {
      const lat = Number(body.degreesLatitude);
      const lng = Number(body.degreesLongitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return msg("location", `📍 ${V("bodyLocation")}`);
      extras.location = { lat, lng, name: str(body.name), address: str(body.address) };
      const label = [str(body.name), str(body.address)].filter(Boolean).join(" - ");
      return msg("location", `📍 ${type === "liveLocationMessage" ? V("bodyLiveLocation") : label || V("bodyLocation")}\n${mapsUrl(lat, lng)}${str(body.caption) ? `\n${str(body.caption)}` : ""}`);
    }
    case "pollCreationMessage":
    case "pollCreationMessageV2":
    case "pollCreationMessageV3":
    case "pollCreationMessageV5": {
      const options = Array.isArray(body.options) ? body.options.map((o) => str(obj(o)?.optionName)).filter((o): o is string => !!o) : [];
      const question = str(body.name) ?? "";
      extras.poll = { question, options, selectableCount: asNumber(body.selectableOptionsCount) ?? 0 };
      return msg("poll", `📊 ${question}${options.map((o) => `\n• ${o}`).join("")}`);
    }
    case "eventMessage":
      return msg("text", `📅 ${str(body.name) ?? V("bodyEvent")}${str(body.description) ? `\n${str(body.description)}` : ""}`);
    case "callLogMesssage": {
      const video = body.isVideo === true;
      const missed = !fromMe && (body.callOutcome === 1 || body.callOutcome === "MISSED");
      extras.call = { missedIncoming: missed, video };
      const secs = asNumber(body.durationSecs) ?? 0;
      const kind = missed ? (video ? "callMissedVideo" : "callMissedVoice") : fromMe ? (video ? "callOutgoingVideo" : "callOutgoingVoice") : video ? "callIncomingVideo" : "callIncomingVoice";
      return msg("call", missed ? V(kind) : `${V(kind)}${secs ? ` (${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")})` : ""}`);
    }
    case "buttonsResponseMessage":
    case "listResponseMessage":
    case "templateButtonReplyMessage":
      return msg("text", str(body.selectedDisplayText) ?? str(body.title) ?? str(obj(body.singleSelectReply)?.selectedRowId) ?? "");
    default:
      // Loại chưa biết: vẫn giữ (chữ nếu có) để không mất tin; nhật ký giữ bản gốc để chuẩn hóa lại sau
      return msg(`unknown:${type}`, str(body.text) ?? str(body.caption) ?? `[${type}]`);
  }
}

/** Tham số thành viên trong thông báo nhóm: chuỗi mã, hoặc JSON {"id": ...} ở bản mới */
function participantIdFromParam(p: string): string {
  if (p.startsWith("{")) {
    try {
      const o = JSON.parse(p) as { id?: unknown; phoneNumber?: unknown };
      if (typeof o.phoneNumber === "string") return o.phoneNumber;
      if (typeof o.id === "string") return o.id;
    } catch {
      /* giữ nguyên */
    }
  }
  return p;
}

/** Chữ lưu kèm thông báo nhóm (để tìm kiếm / khi không dựng lại được) - dùng mã số, câu thật dựng lúc đọc */
function noticeFallbackText(n: GroupNotice): string {
  const who = (id: string | null) => (id ? `+${jidUser(id)}` : V("someone"));
  switch (n.kind) {
    case "subject":
      return V("noticeSubject", { actor: who(n.actorId), name: `"${n.value ?? ""}"` });
    case "created":
      return V("noticeCreatedNamed", { actor: who(n.actorId), name: `"${n.value ?? ""}"` });
    case "added":
      return V("noticeAdded", { actor: who(n.actorId), targets: n.targetIds.map(who).join(", ") });
    case "removed":
      return V("noticeRemoved", { actor: who(n.actorId), targets: n.targetIds.map(who).join(", ") });
    case "left":
      return V("noticeLeft", { targets: n.targetIds.map(who).join(", ") });
    default:
      return V("noticeGeneric");
  }
}
