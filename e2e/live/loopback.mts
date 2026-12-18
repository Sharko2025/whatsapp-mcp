// Tầng L5: vòng lặp THẬT giữa hai số phụ. Số A = wa-mcp đang test (daemon + MCP như người dùng thật). Số B = "người
// nhắn qua lại" do bộ test điều khiển (socket Baileys thô). Khoảng 20 tin một lượt, chỉ giữa A và B: rủi ro khóa số thấp.
//
// Chuẩn bị (một lần, cần điện thoại):
//   DATA_DIR=live-test-data/a pnpm login      # quét bằng WhatsApp của số A
//   DATA_DIR=live-test-data/b pnpm login      # quét bằng WhatsApp (Business) của số B
//   Hai số phải lưu nhau trong danh bạ điện thoại (A coi B là người quen: luật gửi của kho chỉ cho gửi tới người quen).
// Chạy: pnpm live:loopback        (thư mục live-test-data/ đã nằm trong .gitignore - KHÔNG bao giờ commit)
//
// Kiểm: B->A chữ, định dạng, ảnh, tài liệu, trả lời, cảm xúc, sửa, xóa với mọi người (A lưu đúng, tải + giải mã file);
// A->B qua MCP: send_message, send_file, react_to_message, recall_message (B nhận đúng); đồng bộ đã đọc: A đánh dấu đã đọc
// -> B thấy biên nhận "đã xem" CHỈ KHI A bật Thông báo đã xem (CLAUDE.md: tôn trọng cài đặt riêng tư của số).
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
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

const ROOT = path.resolve(new URL("../..", import.meta.url).pathname);
const A_DIR = path.resolve(process.env.LIVE_A_DIR ?? path.join(ROOT, "live-test-data", "a"));
const B_DIR = path.resolve(process.env.LIVE_B_DIR ?? path.join(ROOT, "live-test-data", "b"));
const PORT = Number(process.env.LIVE_A_PORT ?? 3296);
const BASE = `http://127.0.0.1:${PORT}`;
const RUN = crypto.randomBytes(3).toString("hex");
const tsx = path.join(ROOT, "node_modules", ".bin", "tsx");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = createLogger({ name: "l5", level: "warn" });

type Step = { name: string; ok: boolean; ms: number; detail?: string };
const steps: Step[] = [];
async function step(name: string, fn: () => Promise<void>): Promise<void> {
  const t0 = Date.now();
  try {
    await fn();
    steps.push({ name, ok: true, ms: Date.now() - t0 });
    console.log(`  ✓ ${name}`);
  } catch (err) {
    steps.push({ name, ok: false, ms: Date.now() - t0, detail: err instanceof Error ? err.message : String(err) });
    console.log(`  ✗ ${name}: ${err instanceof Error ? err.message : String(err)}`);
  }
}
async function until<T>(what: string, fn: () => T | null | undefined | false, ms = 60_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`hết giờ chờ: ${what}`);
    await sleep(500);
  }
}

function linked(dir: string) {
  const account = activeAccount(loadOrImportAccountRegistry(dir));
  if (!account) throw new Error(`${dir}: chưa liên kết số nào (DATA_DIR=${path.relative(ROOT, dir)} pnpm login)`);
  const paths = accountPaths(dir, account.id);
  if (!fs.existsSync(paths.credentialsFile)) throw new Error(`${dir}: số ${account.id} không còn khóa - liên kết lại`);
  return { account, paths, keyHex: loadOrCreateAppSecrets(dir).secrets.credentialsKeyHex };
}

// ---------- chuẩn bị ----------
const A = linked(A_DIR);
const B = linked(B_DIR);
assert.notEqual(A.account.id, B.account.id, "A và B phải là hai số khác nhau");
const A_JID = `${A.account.id}@s.whatsapp.net`;
const B_JID = `${B.account.id}@s.whatsapp.net`;
console.log(`L5 lượt ${RUN}: A=${A.account.id.slice(0, 4)}…  B=${B.account.id.slice(0, 4)}…`);

const procs: ChildProcess[] = [];
let closeB: (() => void) | null = null;
const cleanup = () => {
  closeB?.();
  for (const p of procs) p.kill("SIGTERM");
};
process.on("exit", cleanup);
process.on("SIGINT", () => process.exit(130));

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

const b = await openRawBaileysSocket({ authFile: B.paths.credentialsFile, keyHex: B.keyHex, log });
closeB = b.close;
const bInbox: WAMessage[] = [];
const bReceipts: Array<{ id: string; status: number }> = [];
b.sock.ev.on("messages.upsert", ({ messages }) => bInbox.push(...messages.filter((m) => m.key.remoteJid === A_JID || m.key.remoteJid?.endsWith("@lid"))));
b.sock.ev.on("messages.update", (us) => {
  for (const u of us) if (u.update.status !== undefined && u.update.status !== null) bReceipts.push({ id: u.key.id ?? "", status: Number(u.update.status) });
});

const aDb = openArchiveDatabase(A.paths.databaseFile);
const aMsg = (where: string, ...params: Array<string | number>) => aDb.prepare(`SELECT * FROM messages WHERE ${where} ORDER BY id DESC LIMIT 1`).get(...params) as Record<string, unknown> | undefined;

// ---------- B -> A ----------
console.log("B -> A");
const sent: Record<string, string> = {};
const bSend = async (label: string, content: Parameters<typeof b.sock.sendMessage>[1], opts?: Parameters<typeof b.sock.sendMessage>[2]) => {
  const m = await b.sock.sendMessage(A_JID, content, opts);
  sent[label] = m!.key.id!;
  return m!;
};

await step("chữ", async () => {
  await bSend("text", { text: `L5 ${RUN} chữ thường` });
  await until("A lưu tin chữ", () => aMsg("msg_id = ?", sent.text!));
});
await step("định dạng *đậm* _nghiêng_ giữ nguyên dấu", async () => {
  await bSend("fmt", { text: `L5 ${RUN} *đậm* _nghiêng_ ~gạch~` });
  const m = await until("A lưu tin định dạng", () => aMsg("msg_id = ?", sent.fmt!));
  assert.match(String(m.text), /\*đậm\* _nghiêng_ ~gạch~/);
});
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
await step("ảnh: tải + giải mã ngay", async () => {
  await bSend("image", { image: PNG, caption: `L5 ${RUN} ảnh` });
  await until("A tải xong ảnh", () => aDb.prepare("SELECT 1 FROM attachments WHERE msg_id = ? AND status = 'done'").get(sent.image!), 90_000);
});
await step("tài liệu", async () => {
  await bSend("doc", { document: Buffer.from(`L5 ${RUN} tài liệu`), mimetype: "text/plain", fileName: `l5-${RUN}.txt` });
  await until("A tải xong tài liệu", () => aDb.prepare("SELECT 1 FROM attachments WHERE msg_id = ? AND status = 'done'").get(sent.doc!), 90_000);
});
await step("trả lời (trích dẫn)", async () => {
  const quoted = { key: { remoteJid: A_JID, fromMe: true, id: sent.text! }, message: { conversation: `L5 ${RUN} chữ thường` } } as WAMessage;
  await bSend("reply", { text: `L5 ${RUN} trả lời` }, { quoted });
  const m = await until("A lưu tin trả lời", () => aMsg("msg_id = ?", sent.reply!));
  assert.equal(m.quote_msg_id, sent.text);
});
await step("cảm xúc", async () => {
  await b.sock.sendMessage(A_JID, { react: { text: "❤️", key: { remoteJid: A_JID, fromMe: true, id: sent.text! } } });
  await until("A lưu cảm xúc", () => aDb.prepare("SELECT 1 FROM message_reaction_taps WHERE msg_id = ?").get(sent.text!));
});
await step("sửa tin", async () => {
  await b.sock.sendMessage(A_JID, { text: `L5 ${RUN} đã sửa`, edit: { remoteJid: A_JID, fromMe: true, id: sent.fmt! } });
  await until("A cập nhật tin đã sửa", () => aMsg("msg_id = ? AND edited_at IS NOT NULL", sent.fmt!));
});
await step("xóa với mọi người", async () => {
  await b.sock.sendMessage(A_JID, { delete: { remoteJid: A_JID, fromMe: true, id: sent.reply! } });
  await until("A ghi tin bị xóa", () => aMsg("msg_id = ? AND recalled_at IS NOT NULL", sent.reply!));
});

// ---------- A -> B qua MCP (như Claude) ----------
console.log("A -> B qua MCP");
const mcp = new Client({ name: "l5", version: "1.0.0" });
await mcp.connect(new StdioClientTransport({ command: tsx, args: ["--disable-warning=ExperimentalWarning", "src/bin/run-mcp-stdio-server.ts"], cwd: ROOT, env: env as Record<string, string>, stderr: "inherit" }));
const tool = async (name: string, args: Record<string, unknown>) => {
  const r = (await mcp.callTool({ name, arguments: args })) as { content: Array<{ text?: string }>; isError?: boolean };
  const text = r.content.map((c) => c.text ?? "").join("\n");
  if (r.isError) throw new Error(`${name}: ${text}`);
  return text;
};
const bGot = (pred: (m: WAMessage) => boolean) => bInbox.find((m) => !m.key.fromMe && pred(m));
const textOf = (m: WAMessage) => m.message?.conversation ?? m.message?.extendedTextMessage?.text ?? "";

await step("send_message", async () => {
  await tool("send_message", { thread_id: B_JID, text: `L5 ${RUN} từ Claude **đậm**` });
  const m = await until("B nhận tin", () => bGot((x) => textOf(x).includes(`L5 ${RUN} từ Claude`)));
  assert.match(textOf(m), /\*đậm\*/, "markdown **đậm** thành *đậm* của WhatsApp");
});
await step("send_file", async () => {
  const file = path.join(A_DIR, `l5-${RUN}.png`);
  fs.writeFileSync(file, PNG);
  await tool("send_file", { thread_id: B_JID, file_paths: [file], text: `L5 ${RUN} kèm ảnh` });
  await until("B nhận ảnh", () => bGot((x) => !!x.message?.imageMessage));
  await until("B nhận chữ sau ảnh", () => bGot((x) => textOf(x).includes(`L5 ${RUN} kèm ảnh`)));
  fs.rmSync(file, { force: true });
});
await step("react_to_message", async () => {
  const row = await until("tin của B trong kho A", () => aMsg("msg_id = ?", sent.text!));
  await tool("react_to_message", { message_id: Number(row.id), reaction: "thanks" });
  await until("B nhận cảm xúc", () => bInbox.find((x) => x.message?.reactionMessage?.text === "🙏"));
});
await step("recall_message (xóa với mọi người)", async () => {
  const list = await tool("list_outbox", { status: "sent", limit: 5 });
  const id = Number(/#(\d+)/.exec(list)?.[1] ?? /id[=: ]+(\d+)/i.exec(list)?.[1]);
  assert.ok(id > 0, `không đọc được mã mục hàng đợi từ list_outbox: ${list.slice(0, 200)}`);
  await tool("recall_message", { id });
  await until("B nhận lệnh xóa", () => bInbox.find((x) => x.message?.protocolMessage?.type === 0));
});

// ---------- đồng bộ đã đọc ----------
console.log("Đồng bộ đã đọc");
await step("A đánh dấu đã đọc -> biên nhận theo cài đặt Thông báo đã xem của A", async () => {
  const m = await bSend("seen", { text: `L5 ${RUN} xem giúp` });
  await until("A lưu tin cần đọc", () => aMsg("msg_id = ?", sent.seen!));
  await call(`/api/threads/${encodeURIComponent(B_JID)}/read`, {});
  await sleep(20_000);
  const receiptsOn = aDb.prepare("SELECT value FROM meta WHERE key = 'wa_read_receipts'").get() as { value: string } | undefined;
  const read = bReceipts.some((r) => r.id === m.key.id && r.status >= 4);
  console.log(`    Thông báo đã xem của A: ${receiptsOn?.value ?? "chưa biết"}; B thấy đã xem: ${read}`);
  if (receiptsOn?.value?.includes("false")) assert.equal(read, false, "A tắt Thông báo đã xem mà B vẫn thấy đã xem");
});

// ---------- kết quả ----------
await mcp.close();
aDb.close();
const failed = steps.filter((s) => !s.ok);
const report = { run: RUN, at: new Date().toISOString(), passed: steps.length - failed.length, failed: failed.length, steps };
fs.mkdirSync(path.join(ROOT, "live-test-data", "reports"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "live-test-data", "reports", `loopback-${report.at.slice(0, 19).replace(/:/g, "")}.json`), JSON.stringify(report, null, 2));
console.log(`\n${report.passed}/${steps.length} bước đạt${failed.length ? ` - hỏng: ${failed.map((s) => s.name).join(", ")}` : ""}`);
process.exit(failed.length ? 1 : 0);
