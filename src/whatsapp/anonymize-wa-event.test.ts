import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findLeaks, WaAnonymizer } from "./anonymize-wa-event.js";
import { normalizeWhatsAppMessage } from "./normalize-whatsapp-message.js";

const ME = "84912345678@s.whatsapp.net";
const HOA = "84987654321@s.whatsapp.net";
const HOA_LID = "201234567890123@lid";
const GROUP = "120363041234567890@g.us";

/** Một đợt sự kiện "thật" có đủ loại dữ liệu nhạy cảm */
const realEvent = {
  kind: "messages",
  source: "live",
  messages: [
    {
      key: { remoteJid: GROUP, fromMe: false, id: "3EB0C4A1B2C3D4E5F6A7", participant: HOA },
      messageTimestamp: 1766100000,
      pushName: "Nguyễn Thị Hoa",
      message: {
        extendedTextMessage: {
          text: "Chào @84912345678, hợp đồng *Pebsteel* gửi https://drive.google.com/abc123 nhé, SĐT 0909123456",
          contextInfo: { mentionedJid: [ME], stanzaId: "3EB0AAAABBBBCCCCDDDD", participant: ME, quotedMessage: { conversation: "Bảng giá tháng 12" } },
        },
      },
    },
    {
      key: { remoteJid: HOA, fromMe: false, id: "3EB0FFFFEEEEDDDDCCCC" },
      messageTimestamp: { low: 1766100060, high: 0, unsigned: true },
      message: {
        documentMessage: {
          mimetype: "application/pdf",
          fileName: "Hop dong Hoa 2026.pdf",
          caption: "Bản ký rồi",
          url: "https://mmg.whatsapp.net/v/t62.7119-24/secret-token",
          directPath: "/v/t62.7119-24/secret-token",
          mediaKey: { type: "Buffer", data: "c2VjcmV0LW1lZGlhLWtleS0zMi1ieXRlcy0hISEhISEh" },
          jpegThumbnail: { type: "Buffer", data: "/9j/4AAQSkZJRgABAQ" },
          fileLength: 123456,
        },
      },
    },
    {
      key: { remoteJid: HOA, fromMe: false, id: "3EB0123412341234ABCD" },
      messageTimestamp: 1766100120,
      message: {
        contactMessage: {
          displayName: "Trần Văn Bình",
          vcard: "BEGIN:VCARD\nVERSION:3.0\nFN:Trần Văn Bình\nTEL;type=CELL;waid=84901112223:+84 90 111 2223\nEND:VCARD",
        },
      },
    },
    {
      key: { remoteJid: HOA, fromMe: false, id: "3EB0REACTREACTREACT1" },
      messageTimestamp: 1766100180,
      message: { reactionMessage: { key: { remoteJid: HOA, fromMe: true, id: "3EB0FFFFEEEEDDDDCCCC" }, text: "❤️", senderTimestampMs: 1766100180000 } },
    },
  ],
};

describe("ẩn danh sự kiện WhatsApp cho fixture (repo công khai)", () => {
  const a = new WaAnonymizer();
  const anon = a.anonymize(realEvent);
  const json = JSON.stringify(anon);

  it("không còn tên, số điện thoại, chữ tin, tên file, link, mã thật", () => {
    for (const secret of ["Hoa", "Nguyễn", "Pebsteel", "drive.google", "0909123456", "84912345678", "84987654321", "120363041234567890", "Bình", "84901112223", "secret-token", "Bảng giá", "Hop dong", "3EB0C4A1B2C3D4E5F6A7", "c2VjcmV0", "/9j/"]) {
      assert.ok(!json.includes(secret), `còn lộ: ${secret}`);
    }
    assert.deepEqual(findLeaks(realEvent, anon), []);
  });

  it("giữ cấu trúc: loại tin, mimetype, độ dài chữ, định dạng, emoji, đuôi JID", () => {
    const [m0, m1, m2, m3] = anon.messages as Array<Record<string, any>>;
    assert.match(m0!.key.remoteJid, /^\d+@g\.us$/);
    assert.match(m0!.key.participant, /^\d+@s\.whatsapp\.net$/);
    const text = m0!.message.extendedTextMessage.text as string;
    assert.equal(Array.from(text).length, Array.from(realEvent.messages[0]!.message.extendedTextMessage!.text).length);
    assert.match(text, /\*Xx+\*/, "giữ ký hiệu đậm của WhatsApp");
    assert.equal(m1!.message.documentMessage.mimetype, "application/pdf");
    assert.equal(m1!.message.documentMessage.fileLength, 123456);
    assert.equal(m3!.message.reactionMessage.text, "❤️");
    assert.match(m2!.message.contactMessage.vcard, /^BEGIN:VCARD\nVERSION:3.0\nFN:Xx+ Xx+ Xx+\nTEL;type=CELL;waid=\d+:\+00 00 000 0000\nEND:VCARD$/);
  });

  it("đổi nhất quán: nhắc tên trong chữ = mentionedJid, cảm xúc trỏ đúng tin đã đổi mã", () => {
    const [m0, m1, , m3] = anon.messages as Array<Record<string, any>>;
    const mentioned = (m0!.message.extendedTextMessage.contextInfo.mentionedJid[0] as string).split("@")[0];
    assert.ok((m0!.message.extendedTextMessage.text as string).includes(`@${mentioned}`));
    assert.equal(m3!.message.reactionMessage.key.id, m1!.key.id);
    assert.equal(m0!.message.extendedTextMessage.contextInfo.participant, m0!.message.extendedTextMessage.contextInfo.mentionedJid[0]);
  });

  it("dời mốc thời gian về 2026-01-01, giữ khoảng cách; Long cũng đổi", () => {
    const [m0, m1, , m3] = anon.messages as Array<Record<string, any>>;
    assert.equal(m0!.messageTimestamp, Date.parse("2026-01-01T00:00:00Z") / 1000);
    assert.equal(m1!.messageTimestamp - m0!.messageTimestamp, 60);
    assert.equal(m3!.message.reactionMessage.senderTimestampMs, (m0!.messageTimestamp + 180) * 1000);
  });

  it("LID đổi sang LID giả, cùng LID ở hai chỗ thành cùng số giả", () => {
    const b = new WaAnonymizer();
    const out = b.anonymize({ x: HOA_LID, y: [HOA_LID, `${HOA_LID.split("@")[0]}:3@lid`] }) as { x: string; y: string[] };
    assert.match(out.x, /^1000000\d+@lid$/);
    assert.equal(out.y[0], out.x);
    assert.equal(out.y[1], out.x.replace("@lid", ":3@lid"));
  });

  it("giữ tên enum ở trường type / …Type, nhưng chữ IN HOA trong nội dung tin vẫn bị thay", () => {
    const real = {
      protocolMessage: { type: "INITIAL_SECURITY_NOTIFICATION_SETTING_SYNC" },
      historySyncNotification: { syncType: "INITIAL_BOOTSTRAP" },
      messageStubType: "E2E_ENCRYPTED",
      conversation: "HELLO_BOSS GIAM_DOC",
      extendedTextMessage: { text: "ANH_HOA", previewType: "NONE" },
    };
    const anon = new WaAnonymizer().anonymize(real) as typeof real;
    assert.equal(anon.protocolMessage.type, "INITIAL_SECURITY_NOTIFICATION_SETTING_SYNC");
    assert.equal(anon.messageStubType, "E2E_ENCRYPTED");
    assert.equal(anon.extendedTextMessage.previewType, "NONE");
    assert.doesNotMatch(anon.conversation, /HELLO|BOSS|GIAM|DOC/);
    assert.doesNotMatch(anon.extendedTextMessage.text, /ANH|HOA/);
    assert.deepEqual(findLeaks(real, anon), []);
  });

  it("mốc thời gian dạng chuỗi cũng dời (không thành 0)", () => {
    const anon = new WaAnonymizer().anonymize({ messageTimestamp: "1766156214", receiptTimestamp: "1766156220" }) as Record<string, string>;
    const t = Number(anon.messageTimestamp);
    assert.ok(t >= Date.parse("2026-01-01T00:00:00Z") / 1000 && t < Date.parse("2026-02-01T00:00:00Z") / 1000, String(t));
    assert.equal(Number(anon.receiptTimestamp) - t, 6, "giữ khoảng cách");
  });

  it("bản ẩn danh vẫn chuẩn hóa được như bản gốc (cùng loại tin)", () => {
    const ctx = { selfJid: ME, selfLid: null, resolve: (j: string) => j };
    const actx = { selfJid: (anon.messages[0] as any).message.extendedTextMessage.contextInfo.mentionedJid[0], selfLid: null, resolve: (j: string) => j };
    const kinds = (msgs: unknown[], c: typeof ctx) =>
      msgs.map((m) => {
        const r = normalizeWhatsAppMessage(m, c) as { kind: string; message?: { msgType: string } };
        return r.kind === "message" ? r.message!.msgType : r.kind;
      });
    assert.deepEqual(kinds(anon.messages as unknown[], actx), kinds(realEvent.messages, ctx));
  });
});
