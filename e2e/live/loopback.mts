// Tầng L5: vòng lặp THẬT giữa số A (wa-mcp đang test: daemon + MCP như người dùng thật) và "người nhắn qua lại" B.
// Khoảng 20 tin một lượt, chỉ giữa A và B: rủi ro khóa số thấp. B có hai cách:
//
//   Tự động  (pnpm live:loopback)          B là số phụ thứ hai liên kết vào máy này, bộ test điều khiển (socket Baileys thô).
//            Chuẩn bị: DATA_DIR=live-test-data/a pnpm wa:login ; DATA_DIR=live-test-data/b pnpm wa:login ; A và B lưu nhau
//            trong danh bạ (luật gửi của kho chỉ cho gửi tới người quen).
//   Bằng tay (pnpm live:loopback:manual)   B là điện thoại CÁ NHÂN của bạn, KHÔNG liên kết gì vào máy này. Script bảo bạn
//            gửi gì (chữ, ảnh, file, trả lời, cảm xúc, sửa, xóa), tự kiểm phía A, rồi hỏi bạn thấy gì trên điện thoại.
//            Chuẩn bị: chỉ cần DATA_DIR=live-test-data/a pnpm wa:login. Khoảng 10 phút.
//
// live-test-data/ nằm trong .gitignore - KHÔNG bao giờ commit.
// Kiểm: B->A chữ, định dạng, ảnh, tài liệu, trả lời, cảm xúc, sửa, xóa với mọi người (A lưu đúng, tải + giải mã file);
// A->B qua MCP: send_message, send_file, react_to_message, recall_message (hàng đợi báo đã gửi + B nhận đúng);
// đồng bộ đã đọc: A đánh dấu đã đọc -> B thấy "đã xem" CHỈ KHI A bật Thông báo đã xem (CLAUDE.md: tôn trọng cài đặt
// riêng tư của số).
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import zlib from "node:zlib";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { WAMessage } from "baileys";
import { activeAccount } from "../../src/accounts/account-registry.js";
import { loadOrImportAccountRegistry } from "../../src/accounts/load-or-import-account-registry.js";
import { accountPaths } from "../../src/config/account-paths.js";
import { loadOrCreateAppSecrets } from "../../src/config/app-secrets-store.js";
import { createLogger } from "../../src/shared/logger.js";
import { openArchiveDatabase } from "../../src/storage/open-archive-database.js";
import { openRawBaileysSocket } from "../../src/whatsapp/baileys-connection.js";

const MANUAL = process.argv.includes("--manual") || process.env.LIVE_B === "manual";
const ROOT = path.resolve(new URL("../..", import.meta.url).pathname);
const A_DIR = path.resolve(process.env.LIVE_A_DIR ?? path.join(ROOT, "live-test-data", "a"));
const B_DIR = path.resolve(process.env.LIVE_B_DIR ?? path.join(ROOT, "live-test-data", "b"));
const PORT = Number(process.env.LIVE_A_PORT ?? 3296);
const BASE = `http://127.0.0.1:${PORT}`;
// Mã lượt + nhãn tin ngắn, chỉ chữ thường + số (a1, e5…): bằng tay thì gõ trên điện thoại nhanh, bàn phím không tự sửa
const RUN = crypto.randomBytes(2).toString("hex");
const WAIT = MANUAL ? 5 * 60_000 : 60_000;
const tsx = path.join(ROOT, "node_modules", ".bin", "tsx");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = createLogger({ name: "l5", level: "warn" });

type Step = { name: string; ok: boolean; ms: number; detail?: string };
const steps: Step[] = [];
async function step(name: string, fn: () => Promise<void>): Promise<void> {
  const t0 = Date.now();
  console.log(`\n• ${name}`);
  try {
    await fn();
    steps.push({ name, ok: true, ms: Date.now() - t0 });
    console.log(`  ✓ đạt`);
  } catch (err) {
    steps.push({ name, ok: false, ms: Date.now() - t0, detail: err instanceof Error ? err.message : String(err) });
    console.log(`  ✗ hỏng: ${err instanceof Error ? err.message : String(err)}`);
  }
}
async function until<T>(what: string, fn: () => T | null | undefined | false | Promise<T | null | undefined | false>, ms = WAIT): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`hết giờ chờ: ${what}`);
    await sleep(500);
  }
}

function linked(dir: string) {
  const account = activeAccount(loadOrImportAccountRegistry(dir));
  if (!account) throw new Error(`${dir}: chưa liên kết số nào (DATA_DIR=${path.relative(ROOT, dir)} pnpm wa:login)`);
  const paths = accountPaths(dir, account.id);
  if (!fs.existsSync(paths.credentialsFile)) throw new Error(`${dir}: số ${account.id} không còn khóa - liên kết lại`);
  return { account, paths, keyHex: loadOrCreateAppSecrets(dir).secrets.credentialsKeyHex };
}

/** Ảnh vuông một màu, đủ to để nhìn thấy trên điện thoại (PNG tự dựng, không cần thư viện ảnh) */
function solidPng(size: number, rgb: [number, number, number]): Buffer {
  const row = Buffer.alloc(1 + size * 3);
  for (let i = 0; i < size * 3; i++) row[1 + i] = rgb[i % 3]!;
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 8 bit mỗi kênh
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(Array.from({ length: size }, () => row)))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
const PNG = solidPng(96, [11, 122, 85]);

// ---------- chuẩn bị ----------
const A = linked(A_DIR);
const B = MANUAL ? null : linked(B_DIR);
if (B) assert.notEqual(A.account.id, B.account.id, "A và B phải là hai số khác nhau");
const A_JID = `${A.account.id}@s.whatsapp.net`;
console.log(`L5 lượt ${RUN} (${MANUAL ? "bằng tay: B = điện thoại cá nhân" : "tự động"}): A=${A.account.id.slice(0, 4)}…`);

const procs: ChildProcess[] = [];
let closeB: (() => void) | null = null;
let rl: readline.Interface | null = null;
const cleanup = () => {
  closeB?.();
  rl?.close();
  for (const p of procs) p.kill("SIGTERM");
};
process.on("exit", cleanup);
process.on("SIGINT", () => process.exit(130));

if (MANUAL) {
  rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log(
    [
      "",
      "Chuẩn bị trên điện thoại:",
      "  - Điện thoại A (số test) mở mạng, KHÔNG mở cuộc trò chuyện với số cá nhân trong lúc test (mở là WhatsApp tự báo đã xem).",
      "  - Điện thoại cá nhân (B): mở cuộc trò chuyện với số A. Muốn kiểm bước 'đã xem' thì B phải BẬT Thông báo đã xem",
      "    (Cài đặt > Quyền riêng tư) - tắt thì B cũng không thấy dấu xem của người khác.",
      `  - Gõ tin đúng như script ghi (có mã lượt "${RUN}"); viết hoa / thường không sao.`,
    ].join("\n"),
  );
  await rl.question("Sẵn sàng thì nhấn Enter… ");
}
const tell = (what: string) => console.log(`  → Trên điện thoại CÁ NHÂN: ${what}`);
/** Hỏi người dùng thấy gì trên điện thoại cá nhân: c = có, k = không */
async function seen(question: string): Promise<boolean> {
  for (;;) {
    const a = (await rl!.question(`  ? ${question} [c/k] `)).trim().toLowerCase();
    if (a.startsWith("c") || a.startsWith("y")) return true;
    if (a.startsWith("k") || a.startsWith("n")) return false;
  }
}
const confirm = async (question: string) => assert.ok(await seen(question), `bạn trả lời không: ${question}`);

const env = { ...process.env, DATA_DIR: A_DIR, DASHBOARD_PORT: String(PORT), LOG_LEVEL: "warn", WHATSAPP_FAKE: "false" };
const daemon = spawn(tsx, ["--disable-warning=ExperimentalWarning", "src/bin/run-archive-daemon.ts"], { cwd: ROOT, env, stdio: ["ignore", "inherit", "inherit"] });
procs.push(daemon);

// Dashboard của A: tạo / đăng nhập mật khẩu riêng của thư mục test, mở gửi tin cho số A (thư mục chỉ dùng để test)
const PASSWORD_FILE = path.join(A_DIR, "l5-dashboard-password.txt");
const password = fs.existsSync(PASSWORD_FILE) ? fs.readFileSync(PASSWORD_FILE, "utf-8").trim() : crypto.randomBytes(12).toString("hex");
fs.writeFileSync(PASSWORD_FILE, password, { mode: 0o600 });
let cookie = "";
const call = async (p: string, body?: unknown) => {
  const res = await fetch(`${BASE}${p}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { cookie, origin: BASE, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const set = res.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0]!;
  return res;
};
for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(`${BASE}/healthz`)).status < 500) break;
  } catch {
    /* chưa lên */
  }
  await sleep(500);
}
if ((await call("/api/auth/setup", { password, confirm: password })).status === 409) await call("/api/auth/login", { password });
assert.equal((await call("/api/accounts/" + A.account.id + "/read-only", { readOnly: false })).status, 200, "không mở được gửi tin cho số A");
for (let i = 0; i < 180; i++) {
  if (((await (await call("/api/session")).json()) as { state?: string }).state === "running") break;
  if (i === 179) throw new Error("phiên WhatsApp của A không chạy sau 90 giây - xem log daemon ở trên");
  await sleep(500);
}

// Số B tự động: socket thô, nghe tin + biên nhận đến từ A
const bInbox: WAMessage[] = [];
const bReceipts: Array<{ id: string; status: number }> = [];
const b = B ? await openRawBaileysSocket({ authFile: B.paths.credentialsFile, keyHex: B.keyHex, log }) : null;
if (b) {
  closeB = b.close;
  b.sock.ev.on("messages.upsert", ({ messages }) => bInbox.push(...messages.filter((m) => m.key.remoteJid === A_JID || m.key.remoteJid?.endsWith("@lid"))));
  b.sock.ev.on("messages.update", (us) => {
    for (const u of us) if (u.update.status !== undefined && u.update.status !== null) bReceipts.push({ id: u.key.id ?? "", status: Number(u.update.status) });
  });
}

type Row = Record<string, unknown>;
const aDb = openArchiveDatabase(A.paths.databaseFile);
const aMsg = (where: string, ...params: Array<string | number>) => aDb.prepare(`SELECT * FROM messages WHERE ${where} ORDER BY id DESC LIMIT 1`).get(...params) as Row | undefined;
const maxMsgId = () => Number((aDb.prepare("SELECT COALESCE(MAX(id), 0) AS n FROM messages").get() as { n: number }).n);
/** Tin người kia gửi tới A có chứa `words` (không phân biệt hoa thường) */
const incoming = (words: string, afterId = 0) => aMsg("is_self = 0 AND id > ? AND text LIKE ?", afterId, `%${words}%`);
const attachmentDone = (msgId: string) => aDb.prepare("SELECT 1 FROM attachments WHERE msg_id = ? AND status = 'done'").get(msgId);

// ---------- B -> A ----------
console.log("\n=== B -> A ===");
const sent: Record<string, string> = {};
/** Hội thoại của B trong kho A: biết từ tin đầu tiên B gửi (bằng tay thì A có thể lưu theo số hoặc theo LID) */
let peerThread = B ? `${B.account.id}@s.whatsapp.net` : "";
type BSock = NonNullable<typeof b>["sock"];
const bSend = async (content: Parameters<BSock["sendMessage"]>[1], opts?: Parameters<BSock["sendMessage"]>[2]) => (await b!.sock.sendMessage(A_JID, content, opts))!;
/** Tin gửi từ B: tự động thì socket B gửi rồi chờ đúng mã tin; bằng tay thì nhắc người dùng rồi chờ tin khớp chữ */
async function fromB(label: string, auto: () => Promise<WAMessage>, manualHint: string, find: () => Row | undefined): Promise<Row> {
  let row: Row;
  if (b) {
    const id = (await auto()).key.id!;
    row = await until(`A lưu tin "${label}"`, () => aMsg("msg_id = ?", id));
  } else {
    tell(manualHint);
    row = await until(`A nhận tin "${label}"`, find);
  }
  sent[label] = String(row.msg_id);
  return row;
}
/** Thao tác trên tin đã có (trả lời / cảm xúc / sửa / xóa): tự động thì socket B làm, bằng tay thì nhắc người dùng */
async function byB(auto: () => Promise<unknown>, manualHint: string): Promise<void> {
  if (b) await auto();
  else tell(manualHint);
}
const keyOnB = (label: string) => ({ remoteJid: A_JID, fromMe: true, id: sent[label]! });

await step("chữ", async () => {
  const text = `L5 ${RUN} a1`;
  const row = await fromB("text", () => bSend({ text }), `gửi cho A tin:  ${text}`, () => incoming(text));
  peerThread = String(row.thread_id);
});
await step("định dạng *b2* _c3_ ~d4~ giữ nguyên dấu", async () => {
  const text = `L5 ${RUN} *b2* _c3_ ~d4~`;
  const row = await fromB("fmt", () => bSend({ text }), `gửi cho A tin:  ${text}`, () => incoming(`L5 ${RUN} *`));
  // Kiểm DẤU định dạng còn nguyên (gõ tay trên điện thoại có thể sai chữ bên trong, vd ~4~)
  assert.match(String(row.text), /\*[^*\s]+\* _[^_\s]+_ ~[^~\s]+~/, "kho phải giữ nguyên dấu * _ ~ của WhatsApp");
});
await step("ảnh: tải + giải mã ngay", async () => {
  const caption = `L5 ${RUN} e5`;
  await fromB("image", () => bSend({ image: PNG, caption }), `gửi cho A một ẢNH bất kỳ, chú thích:  ${caption}`, () => incoming(caption));
  await until("A tải xong ảnh", () => attachmentDone(sent.image!), 120_000);
});
await step("tài liệu", async () => {
  const start = maxMsgId();
  await fromB(
    "doc",
    () => bSend({ document: Buffer.from(`L5 ${RUN} tai lieu`), mimetype: "text/plain", fileName: `l5-${RUN}.txt` }),
    "gửi cho A một TÀI LIỆU (file: PDF, Word…) bất kỳ, nhỏ thôi",
    () =>
      aDb
        .prepare("SELECT m.* FROM messages m JOIN attachments a ON a.msg_id = m.msg_id WHERE m.is_self = 0 AND m.id > ? AND a.kind = 'file' ORDER BY m.id DESC LIMIT 1")
        .get(start) as Row | undefined,
  );
  await until("A tải xong tài liệu", () => attachmentDone(sent.doc!), 120_000);
});
await step("trả lời (trích dẫn)", async () => {
  const text = `L5 ${RUN} f6`;
  const quoted = { key: keyOnB("text"), message: { conversation: `L5 ${RUN} a1` } } as WAMessage;
  const row = await fromB("reply", () => bSend({ text }, { quoted }), `vuốt TRẢ LỜI tin "L5 ${RUN} a1", gõ:  ${text}`, () => incoming(text));
  assert.equal(row.quote_msg_id, sent.text, "tin trả lời phải trích đúng tin 'a1'");
});
await step("cảm xúc", async () => {
  await byB(() => b!.sock.sendMessage(A_JID, { react: { text: "❤️", key: keyOnB("text") } }), `thả ❤️ vào tin "L5 ${RUN} a1"`);
  await until("A lưu cảm xúc", () => aDb.prepare("SELECT 1 FROM message_reaction_taps WHERE msg_id = ?").get(sent.text!));
});
await step("sửa tin", async () => {
  await byB(() => b!.sock.sendMessage(A_JID, { text: `L5 ${RUN} g7`, edit: keyOnB("fmt") }), `nhấn giữ tin "*b2* _c3_…" > Sửa, đổi thành:  L5 ${RUN} g7`);
  const row = await until("A cập nhật tin đã sửa", () => aMsg("msg_id = ? AND edited_at IS NOT NULL", sent.fmt!));
  assert.match(String(row.text), /g7/i, "chữ trong kho phải là bản đã sửa");
});
await step("xóa với mọi người", async () => {
  await byB(() => b!.sock.sendMessage(A_JID, { delete: keyOnB("reply") }), `nhấn giữ tin "L5 ${RUN} f6" > Xóa > Xóa với mọi người`);
  await until("A ghi tin bị xóa", () => aMsg("msg_id = ? AND recalled_at IS NOT NULL", sent.reply!));
});

// ---------- A -> B qua MCP (như Claude) ----------
console.log("\n=== A -> B qua MCP ===");
const mcp = new Client({ name: "l5", version: "1.0.0" });
await mcp.connect(
  new StdioClientTransport({ command: tsx, args: ["--disable-warning=ExperimentalWarning", "src/bin/run-mcp-stdio-server.ts"], cwd: ROOT, env: env as Record<string, string>, stderr: "inherit" }),
);
const tool = async (name: string, args: Record<string, unknown>) => {
  const r = (await mcp.callTool({ name, arguments: args })) as { content: Array<{ text?: string }>; isError?: boolean };
  const text = r.content.map((c) => c.text ?? "").join("\n");
  if (r.isError) throw new Error(`${name}: ${text}`);
  return text;
};
const bGot = (pred: (m: WAMessage) => boolean) => bInbox.find((m) => !m.key.fromMe && pred(m));
const textOf = (m: WAMessage) => m.message?.conversation ?? m.message?.extendedTextMessage?.text ?? m.message?.imageMessage?.caption ?? "";
/** Mục hàng đợi chứa `words`, chờ tới khi gửi xong; báo lỗi ngay nếu gửi hỏng */
const outboxSent = (words: string) =>
  until(
    `hàng đợi gửi xong "${words}"`,
    () => {
      const row = aDb.prepare("SELECT * FROM outbox WHERE text LIKE ? ORDER BY id DESC LIMIT 1").get(`%${words}%`) as Row | undefined;
      if (row?.status === "failed") throw new Error(`gửi hỏng: ${String(row.error)}`);
      return row?.status === "sent" ? row : undefined;
    },
    120_000,
  );
let sentOutboxId = 0;

await step("send_message", async () => {
  await tool("send_message", { thread_id: peerThread, text: `L5 ${RUN} tu Claude **dam**` });
  sentOutboxId = Number((await outboxSent(`L5 ${RUN} tu Claude`)).id);
  if (b) {
    const m = await until("B nhận tin", () => bGot((x) => textOf(x).includes(`L5 ${RUN} tu Claude`)));
    assert.match(textOf(m), /\*dam\*/, "markdown **dam** thành *dam* của WhatsApp");
  } else {
    await confirm(`Điện thoại cá nhân nhận tin "L5 ${RUN} tu Claude dam", chữ "dam" in ĐẬM (không còn dấu *)?`);
  }
});
await step("send_file", async () => {
  // Thư mục tạm, KHÔNG trong thư mục data của A: kho chặn gửi file nằm trong data (DB, khóa đăng nhập)
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wa-l5-")), `l5-${RUN}.png`);
  fs.writeFileSync(file, PNG);
  try {
    await tool("send_file", { thread_id: peerThread, file_paths: [file], text: `L5 ${RUN} kem anh` });
    await outboxSent(`L5 ${RUN} kem anh`);
    if (b) {
      await until("B nhận ảnh", () => bGot((x) => !!x.message?.imageMessage));
      await until("B nhận chữ sau ảnh", () => bGot((x) => textOf(x).includes(`L5 ${RUN} kem anh`)));
    } else {
      await confirm(`Điện thoại cá nhân nhận một ẢNH vuông màu xanh lá, rồi tin chữ "L5 ${RUN} kem anh"?`);
    }
  } finally {
    fs.rmSync(path.dirname(file), { recursive: true, force: true });
  }
});
await step("react_to_message", async () => {
  const row = await until("tin của B trong kho A", () => aMsg("msg_id = ?", sent.text!));
  await tool("react_to_message", { message_id: Number(row.id), reaction: "thanks" });
  await until("hàng đợi cảm xúc xong", () => {
    const r = aDb.prepare("SELECT * FROM reaction_requests WHERE msg_id = ? ORDER BY id DESC LIMIT 1").get(sent.text!) as Row | undefined;
    if (r?.error) throw new Error(`thả cảm xúc hỏng: ${String(r.error)}`);
    return r?.done_at;
  });
  if (b) await until("B nhận cảm xúc", () => bInbox.find((x) => x.message?.reactionMessage?.text === "🙏"));
  else await confirm(`Tin "L5 ${RUN} a1" trên điện thoại cá nhân có cảm xúc 🙏 của A?`);
});
await step("recall_message (xóa với mọi người)", async () => {
  assert.ok(sentOutboxId > 0, "cần bước send_message đạt trước");
  await tool("recall_message", { id: sentOutboxId });
  await until("hàng đợi xóa xong", () => {
    const r = aDb.prepare("SELECT recalled_at, recall_error FROM outbox WHERE id = ?").get(sentOutboxId) as Row | undefined;
    if (r?.recall_error) throw new Error(`xóa hỏng: ${String(r.recall_error)}`);
    return r?.recalled_at;
  });
  if (b) await until("B nhận lệnh xóa", () => bInbox.find((x) => x.message?.protocolMessage?.type === 0));
  else await confirm(`Tin "L5 ${RUN} tu Claude dam" trên điện thoại cá nhân đổi thành "Tin nhắn này đã bị xóa"?`);
});

// ---------- đồng bộ đã đọc ----------
console.log("\n=== Đồng bộ đã đọc ===");
await step("A đánh dấu đã đọc -> biên nhận theo cài đặt Thông báo đã xem của A", async () => {
  const text = `L5 ${RUN} h8`;
  await fromB("seen", () => bSend({ text }), `gửi cho A tin:  ${text}   (rồi để yên, đừng mở chat trên điện thoại A)`, () => incoming(text));
  assert.equal((await call(`/api/threads/${encodeURIComponent(peerThread)}/read`, {})).status, 200, "không đánh dấu đã đọc được");
  await sleep(15_000);
  // Nhờ daemon hỏi WhatsApp cài đặt Thông báo đã xem của A ngay lúc này (như nút trên dashboard), chờ có kết quả
  assert.equal((await call("/api/seen-sync/check", {})).status, 200, "không nhờ daemon xem cài đặt đã xem được");
  type SeenSync = { enabled: boolean; zaloShowsSeen: boolean | null; checking: boolean };
  const status = await until("daemon đọc cài đặt Thông báo đã xem của A", async () => {
    const s = (await (await call("/api/seen-sync")).json()) as SeenSync;
    return s.checking ? undefined : s;
  }, 60_000);
  assert.ok(status.enabled, "đồng bộ đã đọc đang tắt trên dashboard của A - bật lại rồi chạy lại");
  const shown = status.zaloShowsSeen;
  const read = b ? bReceipts.some((r) => r.id === sent.seen && r.status >= 4) : await seen(`Tin "${text}" trên điện thoại cá nhân có hai dấu tick XANH (đã xem)?`);
  console.log(`    Thông báo đã xem của A: ${shown === null ? "chưa biết" : shown ? "bật" : "tắt"}; B thấy đã xem: ${read ? "có" : "không"}`);
  if (shown === false) assert.equal(read, false, "A tắt Thông báo đã xem mà B vẫn thấy đã xem");
  if (shown === true) assert.equal(read, true, "A bật Thông báo đã xem mà B không thấy đã xem (B có bật Thông báo đã xem không?)");
});

// ---------- kết quả ----------
await mcp.close();
aDb.close();
const failed = steps.filter((s) => !s.ok);
const report = { run: RUN, mode: MANUAL ? "manual" : "auto", at: new Date().toISOString(), passed: steps.length - failed.length, failed: failed.length, steps };
fs.mkdirSync(path.join(ROOT, "live-test-data", "reports"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "live-test-data", "reports", `loopback-${report.at.slice(0, 19).replace(/:/g, "")}.json`), JSON.stringify(report, null, 2));
console.log(`\n${report.passed}/${steps.length} bước đạt${failed.length ? ` - hỏng: ${failed.map((s) => s.name).join(", ")}` : ""}`);
process.exit(failed.length ? 1 : 0);
