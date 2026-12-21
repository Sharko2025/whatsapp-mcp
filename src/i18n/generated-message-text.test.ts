import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { parseEnv } from "../config/env-schema.js";
import { createDashboardHarness } from "../dashboard/dashboard-test-harness.js";
import { createArchiveMcpServer } from "../mcp/create-archive-mcp-server.js";
import { sampleMessage } from "../storage/archive-store-test-helpers.js";
import { readThread, searchMessages } from "../storage/message-read-queries.js";
import { upsertMessage } from "../storage/message-write-store.js";
import { openArchiveDatabase } from "../storage/open-archive-database.js";
import { replaceFriendDirectory } from "../storage/thread-directory-store.js";
import { lastMessagePreview } from "../storage/thread-list-extras.js";
import { makeJidResolver } from "../whatsapp/jid.js";
import { normalizeWhatsAppMessage } from "../whatsapp/normalize-whatsapp-message.js";
import type { DatabaseSync } from "node:sqlite";
import { generatedSearchText, localizeGeneratedText, localizeQuoteText } from "./generated-message-text.js";

const SELF = "84900000000@s.whatsapp.net";
const LAN = "84901110001@s.whatsapp.net";
const ctx = { selfJid: SELF, selfLid: null, resolve: makeJidResolver(() => null) };
const live = { source: "live" as const, receivedAt: "2026-12-20T03:00:00.000Z" };
let seq = 0;
const at = 1_766_000_000;

/** Tin WhatsApp thật (dạng Baileys) → chuẩn hóa → ghi vào kho, như daemon */
function saveWa(db: DatabaseSync, message: Record<string, unknown> | null, extra: Record<string, unknown> = {}): string {
  const id = `W${++seq}`;
  const raw = { key: { remoteJid: LAN, fromMe: false, id }, messageTimestamp: at + seq, pushName: "Lan", ...(message ? { message } : {}), ...extra };
  const r = normalizeWhatsAppMessage(raw, ctx);
  assert.equal(r.kind, "message", JSON.stringify(r));
  upsertMessage(db, (r as Extract<typeof r, { kind: "message" }>).message, live);
  return id;
}

/** Kho có: cuộc gọi đến có thời lượng, cuộc gọi nhỡ (tin hệ thống), sticker + tin trả lời sticker, vị trí, xem một lần, dòng cũ */
function seeded() {
  const db = openArchiveDatabase(":memory:");
  const ids = {
    callIn: saveWa(db, { callLogMesssage: { isVideo: false, callOutcome: "CONNECTED", durationSecs: 83 } }),
    missed: saveWa(db, null, { messageStubType: 40 }),
    sticker: saveWa(db, { stickerMessage: { directPath: "/s/1" } }),
    replyToSticker: "",
    location: saveWa(db, { locationMessage: { degreesLatitude: 10.77, degreesLongitude: 106.7 } }),
    live: saveWa(db, { liveLocationMessage: { degreesLatitude: 10.77, degreesLongitude: 106.7 } }),
    viewOnce: saveWa(db, { viewOnceMessageV2: { message: { imageMessage: { caption: "bí mật" } } } }),
    oldCall: "OLD1",
  };
  // Trả lời một sticker KHÔNG có trong kho: chữ trích dẫn là "[Nhãn dán]" do plainTextOf ghi
  ids.replyToSticker = saveWa(db, { extendedTextMessage: { text: "dễ thương quá", contextInfo: { stanzaId: "NOT-IN-ARCHIVE", participant: SELF, quotedMessage: { stickerMessage: {} } } } });
  // Dòng cũ (ghi trước bản này): chỉ có chữ tiếng Việt, không extras
  upsertMessage(db, sampleMessage({ msgId: "OLD1", threadId: LAN, senderId: LAN, msgType: "call", text: "Cuộc gọi video nhỡ", sentAt: "2025-12-17T00:00:00.000Z" }), live);
  replaceFriendDirectory(db, [{ threadId: LAN, name: "Lan" }]);
  return { db, ids };
}

const byId = (db: DatabaseSync, lang: "en" | "vi") => new Map(readThread(db, { threadId: LAN, threadType: "user", limit: 50, lang }).map((m) => [m.msgId, m]));

describe("chữ kho tự sinh lúc lưu → ngôn ngữ người đọc", () => {
  it("chữ lưu vẫn là tiếng Việt (không đổi cách lưu, dòng cũ và mới cùng dạng)", () => {
    const { db } = seeded();
    const stored = db.prepare("SELECT msg_type, text FROM messages ORDER BY id").all() as Array<{ msg_type: string; text: string }>;
    const text = (t: string) => stored.filter((r) => r.msg_type === t).map((r) => r.text);
    assert.deepEqual(text("call"), ["Cuộc gọi thoại đến (1:23)", "Cuộc gọi thoại nhỡ", "Cuộc gọi video nhỡ"]);
    assert.deepEqual(text("view_once"), ["[Tin xem một lần - chỉ xem được trên điện thoại]"]);
    assert.match(text("location")[0]!, /^📍 Vị trí\n/);
    assert.match(text("location")[1]!, /^📍 Vị trí trực tiếp\n/);
  });

  it("hàm thuần: cuộc gọi, vị trí, xem một lần, danh thiếp, sự kiện - cả hai chiều; chữ người dùng giữ nguyên", () => {
    const cases: Array<[string, string, string]> = [
      ["call", "Cuộc gọi thoại nhỡ", "Missed voice call"],
      ["call", "Cuộc gọi video nhỡ", "Missed video call"],
      ["call", "Cuộc gọi thoại không trả lời", "Voice call, no answer"],
      ["call", "Cuộc gọi video đi (12:05)", "Outgoing video call (12:05)"],
      ["call", "Cuộc gọi thoại đến (0:07)", "Incoming voice call (0:07)"],
      ["view_once", "[Tin xem một lần - chỉ xem được trên điện thoại]", "[View-once message - can only be viewed on the phone]"],
      ["location", "📍 Vị trí\nhttps://maps.google.com/?q=1,2", "📍 Location\nhttps://maps.google.com/?q=1,2"],
      ["location", "📍 Vị trí trực tiếp\nhttps://maps.google.com/?q=1,2\nđang tới", "📍 Live location\nhttps://maps.google.com/?q=1,2\nđang tới"],
      ["contact", "👤 Danh thiếp", "👤 Contact card"],
      ["text", "📅 Sự kiện\nHọp nhóm", "📅 Event\nHọp nhóm"],
      ["group_event", 'Ai đó đã đổi tên nhóm thành "Mới"', 'Someone changed the group name to "Mới"'],
    ];
    for (const [type, vi, en] of cases) {
      assert.equal(localizeGeneratedText(type, vi, "en"), en, vi);
      assert.equal(localizeGeneratedText(type, vi, "vi"), vi, vi);
      assert.equal(localizeGeneratedText(type, en, "vi"), vi, en);
    }
    // Chữ người dùng: tên địa điểm, tin chữ "Vị trí", danh thiếp có tên, cuộc gọi lạ
    for (const [type, text] of [
      ["location", "📍 Chợ Bến Thành\nhttps://maps.google.com/?q=1,2"],
      ["text", "📍 Vị trí"],
      ["text", "Cuộc gọi thoại nhỡ"],
      ["contact", "👤 Lan (+84 90)"],
      ["call", "Cuộc gọi lạ"],
    ]) assert.equal(localizeGeneratedText(type!, text!, "en"), text);
    assert.equal(localizeQuoteText("[Nhãn dán]", "en"), "[Sticker]");
    assert.equal(localizeQuoteText("[Tin nhắn thoại]", "en"), "[Voice message]");
    assert.equal(localizeQuoteText("[Vị trí]", "en"), "[Location]");
    assert.equal(localizeQuoteText("[Sticker]", "vi"), "[Nhãn dán]");
    assert.equal(localizeQuoteText("chữ thường", "en"), "chữ thường");
    assert.equal(generatedSearchText("call", "Cuộc gọi thoại nhỡ"), "Missed voice call");
    assert.equal(generatedSearchText("text", "chào"), null);
  });

  it("đọc hội thoại (dashboard / MCP dùng chung): tiếng Anh với lang=en, tiếng Việt với lang=vi; cả dòng cũ", () => {
    const { db, ids } = seeded();
    const en = byId(db, "en");
    const vi = byId(db, "vi");
    assert.equal(en.get(ids.callIn)!.text, "Incoming voice call (1:23)");
    assert.equal(vi.get(ids.callIn)!.text, "Cuộc gọi thoại đến (1:23)");
    assert.equal(en.get(ids.missed)!.text, "Missed voice call");
    assert.equal(vi.get(ids.missed)!.text, "Cuộc gọi thoại nhỡ");
    assert.equal(en.get(ids.oldCall)!.text, "Missed video call", "dòng cũ không extras");
    assert.equal(vi.get(ids.oldCall)!.text, "Cuộc gọi video nhỡ");
    assert.match(en.get(ids.location)!.text, /^📍 Location\nhttps:\/\/maps\.google\.com/);
    assert.match(vi.get(ids.location)!.text, /^📍 Vị trí\n/);
    assert.match(en.get(ids.live)!.text, /^📍 Live location\n/);
    assert.equal(en.get(ids.viewOnce)!.text, "[View-once message - can only be viewed on the phone]");
    assert.equal(vi.get(ids.viewOnce)!.text, "[Tin xem một lần - chỉ xem được trên điện thoại]");
    // Sticker: không chữ; tin trả lời sticker ngoài kho: nhãn trích dẫn theo ngôn ngữ
    assert.equal(en.get(ids.sticker)!.text, "");
    assert.equal(en.get(ids.replyToSticker)!.quote!.text, "[Sticker]");
    assert.equal(vi.get(ids.replyToSticker)!.quote!.text, "[Nhãn dán]");
    // Link google maps trong tin vị trí vẫn bấm được sau khi đổi chữ (định dạng dựng lại trên chữ mới)
    assert.ok(en.get(ids.location)!.textStyles.every((s) => s.end <= en.get(ids.location)!.text.length));
  });

  it("xem trước tin cuối trong danh sách hội thoại theo ngôn ngữ", () => {
    const db = openArchiveDatabase(":memory:");
    saveWa(db, null, { messageStubType: 41 });
    assert.equal(lastMessagePreview(db, LAN, "user", "en")!.text, "Missed video call");
    assert.equal(lastMessagePreview(db, LAN, "user", "vi")!.text, "Cuộc gọi video nhỡ");
  });

  it("tìm kiếm: tin mới tìm được bằng cả tiếng Anh lẫn tiếng Việt; dòng cũ vẫn tìm được bằng tiếng Việt", () => {
    const { db, ids } = seeded();
    // Dòng ghi bởi bản trước: chỉ mục chỉ có chữ tiếng Việt (bản này mới thêm bản tiếng Anh lúc ghi)
    const oldRow = db.prepare("SELECT id FROM messages WHERE msg_id = 'OLD1'").get() as { id: number };
    db.prepare("UPDATE messages_fts SET body = 'cuoc goi video nho' WHERE rowid = ?").run(oldRow.id);
    const found = (q: string) => searchMessages(db, { query: q, limit: 20, lang: "en" }).map((m) => m.msgId).sort();
    assert.deepEqual(found("missed call"), [ids.missed].sort());
    assert.deepEqual(found("cuộc gọi nhỡ"), [ids.missed, ids.oldCall].sort());
    assert.deepEqual(found("cuoc goi nho"), [ids.missed, ids.oldCall].sort());
    assert.deepEqual(found("incoming call"), [ids.callIn]);
    assert.deepEqual(found("live location"), [ids.live]);
    assert.deepEqual(found("view once"), [ids.viewOnce]);
    // Kết quả tìm hiện bằng ngôn ngữ người đọc
    assert.equal(searchMessages(db, { query: "cuoc goi nho", limit: 20, lang: "en" }).find((m) => m.msgId === ids.missed)!.text, "Missed voice call");
  });

  it("MCP read_thread: chữ tự sinh bằng tiếng Anh, nằm trong khối dữ liệu", async () => {
    const { db, ids } = seeded();
    const server = createArchiveMcpServer({ db, env: parseEnv({}), mediaRoot: "/media", accountId: "test", readOnly: true });
    const [clientT, serverT] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "0" });
    await Promise.all([server.connect(serverT), client.connect(clientT)]);
    const text = ((await client.callTool({ name: "read_thread", arguments: { thread_id: LAN } })) as { content: Array<{ text: string }> }).content[0]!.text;
    const data = /<(whatsapp_data_[0-9a-f]{8})[^>]*>([\s\S]*?)<\/\1>/.exec(text)?.[2] ?? "";
    for (const en of ["Incoming voice call (1:23)", "Missed voice call", "Missed video call", "📍 Location", "📍 Live location", "[View-once message - can only be viewed on the phone]", '"[Sticker]"']) {
      assert.ok(data.includes(en), `thiếu "${en}" trong khối dữ liệu:\n${data}`);
    }
    assert.doesNotMatch(text, /Cuộc gọi|Vị trí|Tin xem một lần|Nhãn dán/);
    assert.ok(ids.callIn);
  });

  it("dashboard: tin hiện theo ngôn ngữ yêu cầu (cookie lang=vi → tiếng Việt, mặc định tiếng Anh)", async () => {
    const h = await createDashboardHarness();
    const { db } = h.nick("test");
    saveWa(db, { callLogMesssage: { isVideo: true, callOutcome: "MISSED" } });
    saveWa(db, { stickerMessage: { directPath: "/s/2" } });
    saveWa(db, { extendedTextMessage: { text: "haha", contextInfo: { stanzaId: "NONE", participant: SELF, quotedMessage: { stickerMessage: {} } } } });
    const cookie = await h.login();
    type Msgs = { messages: Array<{ msgType: string; text: string; quote: { text: string } | null }> };
    const get = async (init: { cookie: string; lang?: "en" | "vi" }) =>
      ((await (await h.call(`/api/threads/${encodeURIComponent(LAN)}/messages`, init)).json()) as Msgs).messages;
    const vi = await get({ cookie: `${cookie}; lang=vi`, lang: "en" });
    const en = await get({ cookie: `${cookie}; lang=en`, lang: "vi" });
    assert.equal(vi.find((m) => m.msgType === "call")!.text, "Cuộc gọi video nhỡ");
    assert.equal(en.find((m) => m.msgType === "call")!.text, "Missed video call");
    assert.equal(vi.find((m) => m.quote)!.quote!.text, "[Nhãn dán]");
    assert.equal(en.find((m) => m.quote)!.quote!.text, "[Sticker]");
    type Threads = { threads: Array<{ lastMessage: { text: string } | null }> };
    const threads = (await (await h.call("/api/threads", { cookie: `${cookie}; lang=en` })).json()) as Threads;
    assert.ok(threads.threads.length > 0);
  });
});
