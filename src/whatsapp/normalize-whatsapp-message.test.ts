import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseExtras } from "../archive/message-extras.js";
import { makeJidResolver } from "./jid.js";
import { normalizeWhatsAppMessage, timestampSeconds, type NormalizeContext } from "./normalize-whatsapp-message.js";

const SELF = "84900000000@s.whatsapp.net";
const LAN = "84901110001@s.whatsapp.net";
const LAN_LID = "111222333444555@lid";
const GROUP = "120363000000000001@g.us";
const lids: Record<string, string> = { [LAN_LID]: LAN };
const ctx: NormalizeContext = { selfJid: SELF, selfLid: null, resolve: makeJidResolver((l) => lids[l] ?? null) };

const at = 1_766_000_000;
const dm = (message: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ key: { remoteJid: LAN, fromMe: false, id: "ID1" }, messageTimestamp: at, pushName: "Lan", message, ...extra });
const grp = (message: Record<string, unknown>, participant = LAN) => ({ key: { remoteJid: GROUP, fromMe: false, id: "G1", participant }, messageTimestamp: at, pushName: "Lan", message });

function msgOf(raw: unknown) {
  const r = normalizeWhatsAppMessage(raw, ctx);
  assert.equal(r.kind, "message", JSON.stringify(r));
  return (r as Extract<typeof r, { kind: "message" }>).message;
}

describe("normalizeWhatsAppMessage", () => {
  it("tin chữ 1-1: mã hội thoại, người gửi, giờ, pushName", () => {
    const m = msgOf(dm({ conversation: "Chào anh" }));
    assert.equal(m.msgId, "ID1");
    assert.equal(m.threadId, LAN);
    assert.equal(m.threadType, "user");
    assert.equal(m.senderId, LAN);
    assert.equal(m.senderName, "Lan");
    assert.equal(m.isSelf, false);
    assert.equal(m.msgType, "text");
    assert.equal(m.text, "Chào anh");
    assert.equal(m.sentAt, new Date(at * 1000).toISOString());
    assert.equal(m.extrasJson, null);
  });

  it("tin mình gửi: người gửi là mình, không lấy pushName", () => {
    const m = msgOf({ key: { remoteJid: LAN, fromMe: true, id: "ME1" }, messageTimestamp: at, pushName: "Tôi", message: { conversation: "ok" } });
    assert.equal(m.isSelf, true);
    assert.equal(m.senderId, SELF);
    assert.equal(m.senderName, null);
  });

  it("1-1 qua LID: dùng remoteJidAlt, hoặc quy LID về số đã biết", () => {
    const viaAlt = msgOf({ key: { remoteJid: "999@lid", remoteJidAlt: "84907770000@s.whatsapp.net", fromMe: false, id: "L1" }, messageTimestamp: at, message: { conversation: "x" } });
    assert.equal(viaAlt.threadId, "84907770000@s.whatsapp.net");
    const viaMap = msgOf({ key: { remoteJid: LAN_LID, fromMe: false, id: "L2" }, messageTimestamp: at, message: { conversation: "x" } });
    assert.equal(viaMap.threadId, LAN);
    const unknown = msgOf({ key: { remoteJid: "555@lid", fromMe: false, id: "L3" }, messageTimestamp: at, message: { conversation: "x" } });
    assert.equal(unknown.threadId, "555@lid");
  });

  it("nhóm: người gửi là participant (bỏ mã thiết bị, LID -> số)", () => {
    const m = msgOf(grp({ conversation: "hi" }, "84901110001:12@s.whatsapp.net"));
    assert.equal(m.threadId, GROUP);
    assert.equal(m.threadType, "group");
    assert.equal(m.senderId, LAN);
    assert.equal(msgOf(grp({ conversation: "hi" }, LAN_LID)).senderId, LAN);
  });

  it("messageTimestamp dạng Long / chuỗi", () => {
    assert.equal(timestampSeconds({ low: at, high: 0, unsigned: true }), at);
    assert.equal(timestampSeconds(String(at)), at);
    assert.equal(normalizeWhatsAppMessage({ key: { remoteJid: LAN, id: "x", fromMe: false }, message: { conversation: "a" } }, ctx).kind, "skip");
  });

  it("trả lời + nhắc tên: quoteMsgId, extras.quote, nhắc tên LID đổi chữ sang số", () => {
    const m = msgOf(
      grp({
        extendedTextMessage: {
          text: "@111222333444555 xem nè",
          contextInfo: { stanzaId: "Q1", participant: SELF, quotedMessage: { conversation: "tin gốc" }, mentionedJid: [LAN_LID] },
        },
      }),
    );
    assert.equal(m.quoteMsgId, "Q1");
    assert.equal(m.text, "@84901110001 xem nè");
    const e = parseExtras(m.extrasJson);
    assert.deepEqual(e.mentions, [LAN]);
    assert.deepEqual(e.quote, { msgId: "Q1", senderId: SELF, text: "tin gốc" });
  });

  it("thẻ link: extras.link + chữ tìm kiếm", () => {
    const m = msgOf(dm({ extendedTextMessage: { text: "xem https://vd.vn/a", matchedText: "https://vd.vn/a", title: "Trang A", description: "Mô tả" } }));
    const e = parseExtras(m.extrasJson);
    assert.equal(e.link?.domain, "vd.vn");
    assert.equal(e.link?.title, "Trang A");
    assert.match(m.searchExtra ?? "", /Trang A/);
  });

  it("ảnh, video, gif, thoại, tài liệu, nhãn dán: loại + đính kèm", () => {
    const img = msgOf(dm({ imageMessage: { caption: "ảnh", directPath: "/v/1", fileLength: 1234 } }));
    assert.equal(img.msgType, "image");
    assert.equal(img.text, "ảnh");
    assert.deepEqual(img.attachments, [{ kind: "photo", remoteUrl: "/v/1", fileName: null, declaredSize: 1234 }]);
    const vid = msgOf(dm({ videoMessage: { seconds: 33, width: 640, height: 360 } }));
    assert.equal(vid.msgType, "video");
    assert.deepEqual(parseExtras(vid.extrasJson).video, { durationMs: 33_000, width: 640, height: 360 });
    assert.equal(msgOf(dm({ videoMessage: { gifPlayback: true } })).attachments[0]!.kind, "gif");
    assert.equal(msgOf(dm({ audioMessage: { ptt: true } })).msgType, "voice");
    assert.equal(msgOf(dm({ audioMessage: {} })).msgType, "audio");
    const doc = msgOf(dm({ documentWithCaptionMessage: { message: { documentMessage: { fileName: "bao-cao.pdf", caption: "gửi anh" } } } }));
    assert.equal(doc.msgType, "document");
    assert.equal(doc.text, "gửi anh");
    assert.equal(doc.attachments[0]!.fileName, "bao-cao.pdf");
    assert.equal(msgOf(dm({ stickerMessage: {} })).attachments[0]!.kind, "sticker");
    // Không có directPath: khóa tệp theo mã tin
    assert.equal(msgOf(dm({ imageMessage: {} })).attachments[0]!.remoteUrl, "wa:ID1");
  });

  it("tin tự hủy (ephemeral) bọc ngoài: lấy nội dung bên trong", () => {
    assert.equal(msgOf(dm({ ephemeralMessage: { message: { conversation: "biến mất" } } })).text, "biến mất");
  });

  it("xem một lần: không lưu nội dung, không đính kèm", () => {
    const m = msgOf(dm({ viewOnceMessageV2: { message: { imageMessage: { caption: "bí mật" } } } }));
    assert.equal(m.msgType, "view_once");
    assert.equal(m.attachments.length, 0);
    assert.doesNotMatch(m.text, /bí mật/);
    assert.equal(parseExtras(m.extrasJson).viewOnce, true);
  });

  it("danh thiếp vCard, vị trí, bình chọn", () => {
    const card = msgOf(dm({ contactMessage: { displayName: "Minh", vcard: "BEGIN:VCARD\nFN:Minh\nTEL;type=CELL;waid=84902220002:+84 90 222 0002\nEND:VCARD" } }));
    assert.equal(card.msgType, "contact");
    assert.deepEqual(parseExtras(card.extrasJson).contactCard, { userId: "84902220002@s.whatsapp.net", name: "Minh", avatarUrl: null, phone: "+84 90 222 0002", qrUrl: null });
    const loc = msgOf(dm({ locationMessage: { degreesLatitude: 10.77, degreesLongitude: 106.7, name: "Chợ Bến Thành" } }));
    assert.match(loc.text, /Chợ Bến Thành[\s\S]*maps\.google\.com\/\?q=10\.77,106\.7/);
    const poll = msgOf(grp({ pollCreationMessageV3: { name: "Ăn gì?", options: [{ optionName: "Phở" }, { optionName: "Bún" }], selectableOptionsCount: 1 } }));
    assert.equal(poll.text, "📊 Ăn gì?\n• Phở\n• Bún");
    assert.deepEqual(parseExtras(poll.extrasJson).poll, { question: "Ăn gì?", options: ["Phở", "Bún"], selectableCount: 1 });
  });

  it("xóa với mọi người: protocolMessage REVOKE -> recall tin đích", () => {
    const r = normalizeWhatsAppMessage(dm({ protocolMessage: { type: 0, key: { remoteJid: LAN, id: "TARGET", fromMe: false } } }, { key: { remoteJid: LAN, fromMe: false, id: "P1" } }), ctx);
    assert.equal(r.kind, "recall");
    assert.equal((r as Extract<typeof r, { kind: "recall" }>).recall.msgId, "TARGET");
  });

  it("sửa tin: MESSAGE_EDIT -> edit với chữ mới", () => {
    const r = normalizeWhatsAppMessage(dm({ protocolMessage: { type: 14, key: { id: "TARGET" }, editedMessage: { conversation: "chữ mới" }, timestampMs: (at + 60) * 1000 } }), ctx);
    assert.equal(r.kind, "edit");
    const e = (r as Extract<typeof r, { kind: "edit" }>).edit;
    assert.equal(e.msgId, "TARGET");
    assert.equal(e.text, "chữ mới");
    assert.equal(e.editedAt, new Date((at + 60) * 1000).toISOString());
  });

  it("cảm xúc: reactionMessage -> reaction (mã lần thả = id tin cảm xúc; chuỗi rỗng = gỡ)", () => {
    const r = normalizeWhatsAppMessage(dm({ reactionMessage: { key: { remoteJid: LAN, id: "TARGET", fromMe: true }, text: "❤️", senderTimestampMs: at * 1000 } }), ctx);
    assert.equal(r.kind, "reaction");
    const x = (r as Extract<typeof r, { kind: "reaction" }>).reaction;
    assert.deepEqual([x.actionId, x.targetMsgIds, x.reactorId, x.icon], ["ID1", ["TARGET"], LAN, "❤️"]);
  });

  it("thông báo nhóm (stub): thêm người, đổi tên nhóm", () => {
    const add = msgOf({ key: { remoteJid: GROUP, fromMe: false, id: "S1", participant: LAN }, messageTimestamp: at, messageStubType: 27, messageStubParameters: ["84903330003@s.whatsapp.net"] });
    assert.equal(add.msgType, "group_event");
    assert.deepEqual(parseExtras(add.extrasJson).notice, { kind: "added", actorId: LAN, targetIds: ["84903330003@s.whatsapp.net"], value: null });
    const subject = msgOf({ key: { remoteJid: GROUP, fromMe: true, id: "S2" }, messageTimestamp: at, messageStubType: 21, messageStubParameters: ["Tên mới"] });
    assert.deepEqual(parseExtras(subject.extrasJson).notice, { kind: "subject", actorId: SELF, targetIds: [], value: "Tên mới" });
  });

  it("cuộc gọi nhỡ (stub 40/41) -> tin call, missedIncoming", () => {
    const m = msgOf({ key: { remoteJid: LAN, fromMe: false, id: "C1" }, messageTimestamp: at, messageStubType: 41 });
    assert.equal(m.msgType, "call");
    assert.deepEqual(parseExtras(m.extrasJson).call, { missedIncoming: true, video: true });
  });

  it("bỏ qua: trạng thái, kênh, tin chưa giải mã, khóa mã hóa nhóm đơn độc", () => {
    assert.equal(normalizeWhatsAppMessage({ key: { remoteJid: "status@broadcast", id: "x", fromMe: false }, messageTimestamp: at, message: { conversation: "a" } }, ctx).kind, "skip");
    assert.equal(normalizeWhatsAppMessage({ key: { remoteJid: "123@newsletter", id: "x", fromMe: false }, messageTimestamp: at, message: { conversation: "a" } }, ctx).kind, "skip");
    assert.equal(normalizeWhatsAppMessage({ key: { remoteJid: LAN, id: "x", fromMe: false }, messageTimestamp: at, messageStubType: 2 }, ctx).kind, "skip");
    assert.equal(normalizeWhatsAppMessage(dm({ senderKeyDistributionMessage: { groupId: GROUP } }), ctx).kind, "skip");
  });

  it("loại chưa biết vẫn giữ (không mất tin)", () => {
    const m = msgOf(dm({ someFutureMessage: { text: "tin kiểu mới" } }));
    assert.equal(m.msgType, "unknown:someFutureMessage");
    assert.equal(m.text, "tin kiểu mới");
  });

  it("dạng THẬT qua JSON: enum là TÊN, Long là chuỗi (REVOKE, MESSAGE_EDIT, cuộc gọi nhỡ, E2E)", () => {
    const recall = normalizeWhatsAppMessage(dm({ protocolMessage: { type: "REVOKE", key: { remoteJid: LAN, fromMe: false, id: "OLD" } } }, { messageTimestamp: String(at) }), ctx);
    assert.equal(recall.kind, "recall");
    const edit = normalizeWhatsAppMessage(dm({ protocolMessage: { type: "MESSAGE_EDIT", key: { id: "OLD" }, editedMessage: { conversation: "đã sửa" } } }), ctx);
    assert.equal(edit.kind, "edit");
    assert.equal(edit.kind === "edit" && edit.edit.text, "đã sửa");
    const stub = normalizeWhatsAppMessage({ key: { remoteJid: LAN, fromMe: false, id: "S1" }, messageTimestamp: String(at), messageStubType: "REVOKE" }, ctx);
    assert.equal(stub.kind, "recall");
    const call = msgOf({ key: { remoteJid: LAN, fromMe: false, id: "C1" }, messageTimestamp: at, messageStubType: "CALL_MISSED_VIDEO" });
    assert.equal(call.msgType, "call");
    const e2e = normalizeWhatsAppMessage({ key: { remoteJid: LAN, fromMe: false, id: "E1" }, messageTimestamp: at, messageStubType: "E2E_ENCRYPTED" }, ctx);
    assert.equal(e2e.kind, "skip");
  });

  it("vỏ secretEncryptedMessage không thành tin lạ (bản sửa kiểu mới tới qua messages.update)", () => {
    const r = normalizeWhatsAppMessage(dm({ secretEncryptedMessage: { targetMessageKey: { id: "OLD" }, encPayload: "x", secretEncType: "MESSAGE_EDIT" } }), ctx);
    assert.equal(r.kind, "skip");
  });
});

