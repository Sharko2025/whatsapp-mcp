// Tầng L6: canary hằng ngày trên số test A. Bắt sớm khi WhatsApp / Baileys đổi gì đó làm kho hỏng (vd lỗi 405 "client
// outdated"), hoặc khi điện thoại A bị gỡ liên kết. KHÔNG nhắn ai: chỉ gửi MỘT tin vào "Nhắn cho chính mình" của A.
//
//   pnpm live:canary              chạy một lượt ngay (khoảng 1-2 phút)
//   pnpm live:canary install      chạy tự động mỗi ngày lúc 9:05 (launchd, máy phải bật và đã đăng nhập)
//   pnpm live:canary uninstall    gỡ lịch chạy
//   pnpm live:canary status       đã cài chưa + kết quả lần gần nhất
//
// Một lượt: (1) số A còn khóa liên kết; (2) phiên WhatsApp của A nối được (dùng daemon đang chạy, chưa có thì tự bật rồi
// tắt); (3) gửi một tin vào chat của chính mình qua MCP như Claude; (4) hàng đợi báo đã gửi + kho nhận lại đúng tin đó
// (đường nhận cũng chạy); (5) khóa khẩn cấp không bật. Hỏng thì hiện thông báo macOS. Kết quả:
// live-test-data/reports/canary-*.json + live-test-data/reports/canary.log (một dòng mỗi lượt).
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { buildLaunchdPlist, CANARY_LAUNCHD_LABEL } from "../../src/shared/launchd-plist.js";
import { lockHolderPid } from "../../src/shared/single-instance-lock.js";
import { openArchiveDatabase } from "../../src/storage/open-archive-database.js";
import { getKillSwitch } from "../../src/storage/send-control-store.js";
import { linkedAccount, ROOT, sleep, tsxBin } from "./live-account.mjs";

const A_DIR = path.resolve(process.env.LIVE_A_DIR ?? path.join(ROOT, "live-test-data", "a"));
const REPORT_DIR = path.join(ROOT, "live-test-data", "reports");
const LOG_FILE = path.join(REPORT_DIR, "canary.log");
const PORT = Number(process.env.LIVE_A_PORT ?? 3297);
const CONNECT_TIMEOUT_MS = 120_000;
const plistFile = path.join(os.homedir(), "Library", "LaunchAgents", `${CANARY_LAUNCHD_LABEL}.plist`);

// ---------- lịch chạy ----------
const command = process.argv[2] ?? "run";
if (command !== "run") {
  if (process.platform !== "darwin") {
    console.error("Lịch chạy canary dùng launchd (macOS). Máy khác: đặt cron chạy `pnpm live:canary`.");
    process.exit(1);
  }
  const domain = `gui/${process.getuid!()}`;
  const launchctl = (...args: string[]) => {
    try {
      execFileSync("launchctl", args, { stdio: "pipe" });
      return true;
    } catch {
      return false;
    }
  };
  if (command === "install") {
    linkedAccount(A_DIR); // chưa liên kết thì báo ngay, không cài
    fs.mkdirSync(REPORT_DIR, { recursive: true });
    fs.mkdirSync(path.dirname(plistFile), { recursive: true });
    launchctl("bootout", `${domain}/${CANARY_LAUNCHD_LABEL}`);
    fs.writeFileSync(
      plistFile,
      buildLaunchdPlist({
        nodePath: process.execPath,
        projectRoot: ROOT,
        logFile: path.join(REPORT_DIR, "canary-launchd.log"),
        label: CANARY_LAUNCHD_LABEL,
        script: "e2e/live/canary.mts",
        daily: { hour: 9, minute: 5 },
        env: { LIVE_A_DIR: A_DIR },
      }),
    );
    if (!launchctl("bootstrap", domain, plistFile)) {
      console.error(`launchctl bootstrap lỗi. Thử: launchctl bootstrap ${domain} ${plistFile}`);
      process.exit(1);
    }
    console.log(`Đã cài: canary chạy mỗi ngày lúc 9:05 (máy bật và đã đăng nhập). Kết quả: ${path.relative(ROOT, LOG_FILE)}`);
    console.log("Đổi phiên bản node (fnm / nvm) thì chạy lại pnpm live:canary install.");
  } else if (command === "uninstall") {
    launchctl("bootout", `${domain}/${CANARY_LAUNCHD_LABEL}`);
    if (fs.existsSync(plistFile)) fs.rmSync(plistFile);
    console.log("Đã gỡ lịch chạy canary.");
  } else if (command === "status") {
    console.log(`Lịch chạy hằng ngày: ${fs.existsSync(plistFile) ? "ĐÃ CÀI (9:05)" : "chưa cài"}`);
    const last = fs.existsSync(LOG_FILE) ? fs.readFileSync(LOG_FILE, "utf-8").trim().split("\n").slice(-5) : [];
    console.log(last.length ? `5 lượt gần nhất:\n${last.join("\n")}` : "Chưa chạy lượt nào.");
  } else {
    console.error("Cách dùng: pnpm live:canary [run | install | uninstall | status]");
    process.exit(1);
  }
  process.exit(0);
}

// ---------- một lượt ----------
type Check = { name: string; ok: boolean; detail?: string };
const checks: Check[] = [];
const startedAt = new Date();
let spawned: ChildProcess | null = null;
let mcp: Client | null = null;

function notify(title: string, message: string): void {
  if (process.platform !== "darwin" || process.env.CANARY_NO_NOTIFY === "1") return;
  const q = (s: string) => `"${s.replace(/["\\]/g, " ")}"`;
  try {
    execFileSync("osascript", ["-e", `display notification ${q(message)} with title ${q(title)}`], { stdio: "ignore" });
  } catch {
    /* không hiện được thông báo thì vẫn có log */
  }
}

async function check(name: string, fn: () => Promise<string | void>): Promise<boolean> {
  try {
    const detail = await fn();
    checks.push({ name, ok: true, ...(detail ? { detail } : {}) });
    console.log(`  ✓ ${name}${detail ? `: ${detail}` : ""}`);
    return true;
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    checks.push({ name, ok: false, detail });
    console.log(`  ✗ ${name}: ${detail}`);
    return false;
  }
}

async function finish(): Promise<never> {
  await mcp?.close().catch(() => undefined);
  spawned?.kill("SIGTERM");
  const failed = checks.filter((c) => !c.ok);
  const report = { at: startedAt.toISOString(), ok: failed.length === 0, ms: Date.now() - startedAt.getTime(), checks };
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(path.join(REPORT_DIR, `canary-${report.at.slice(0, 19).replace(/:/g, "")}.json`), JSON.stringify(report, null, 2));
  const line = `${report.at} ${report.ok ? "OK  " : "HỎNG"} ${Math.round(report.ms / 1000)}s${failed.length ? ` - ${failed.map((c) => `${c.name}: ${c.detail}`).join("; ")}` : ""}`;
  fs.appendFileSync(LOG_FILE, `${line.replace(/\s+/g, " ").slice(0, 600)}\n`);
  console.log(report.ok ? "\nCanary đạt." : `\nCanary HỎNG: ${failed.map((c) => c.name).join(", ")}`);
  if (!report.ok) notify("wa-mcp canary HỎNG", failed.map((c) => `${c.name}: ${c.detail}`).join(" | ").slice(0, 200));
  process.exit(report.ok ? 0 : 1);
}

console.log(`L6 canary ${startedAt.toISOString()}`);
let A: ReturnType<typeof linkedAccount>;
try {
  A = linkedAccount(A_DIR);
  checks.push({ name: "khóa liên kết của A", ok: true });
} catch (err) {
  checks.push({ name: "khóa liên kết của A", ok: false, detail: err instanceof Error ? err.message : String(err) });
  await finish();
}
const db = openArchiveDatabase(A!.paths.databaseFile);
const selfThread = (db.prepare("SELECT value FROM meta WHERE key = 'self_uid'").get() as { value: string } | undefined)?.value;
type Row = Record<string, unknown>;
const lastConnection = () =>
  db.prepare("SELECT kind, code, detail, at FROM connection_events WHERE at >= ? ORDER BY id DESC LIMIT 1").get(startedAt.toISOString()) as Row | undefined;

const connected = await check("phiên WhatsApp của A nối được", async () => {
  if (!selfThread) throw new Error("kho chưa biết số của chính mình - chạy pnpm start một lần sau khi liên kết");
  const pid = lockHolderPid(path.join(A_DIR, "daemon.lock"));
  if (!pid) {
    const env = { ...process.env, DATA_DIR: A_DIR, DASHBOARD_PORT: String(PORT), LOG_LEVEL: "warn", WHATSAPP_FAKE: "false" };
    spawned = spawn(tsxBin, ["--disable-warning=ExperimentalWarning", "src/bin/run-archive-daemon.ts"], { cwd: ROOT, env, stdio: ["ignore", "ignore", "inherit"] });
  }
  // Daemon có sẵn thì đã nối từ trước: lấy trạng thái nối gần nhất; tự bật thì chờ sự kiện nối của lượt này
  const end = Date.now() + CONNECT_TIMEOUT_MS;
  for (;;) {
    const ev = pid
      ? (db.prepare("SELECT kind, code, detail, at FROM connection_events ORDER BY id DESC LIMIT 1").get() as Row | undefined)
      : lastConnection();
    if (ev?.kind === "connected") return pid ? `dùng daemon đang chạy (pid ${pid})` : "tự bật daemon cho lượt này";
    if (ev?.kind === "logged_out") throw new Error("A đã bị gỡ liên kết (điện thoại A đăng xuất thiết bị, hoặc tắt mạng hơn 14 ngày) - liên kết lại: pnpm wa:login");
    if (ev?.kind === "gave_up") throw new Error(`daemon bỏ cuộc sau nhiều lần nối lại${ev.code ? ` (mã ${String(ev.code)})` : ""}`);
    if (ev?.kind === "closed" && Number(ev.code) === 405) throw new Error("WhatsApp báo client quá cũ (405) - cần nâng Baileys");
    if (Date.now() > end) throw new Error(`không nối được sau ${CONNECT_TIMEOUT_MS / 1000} giây${ev ? ` (gần nhất: ${String(ev.kind)} ${String(ev.code ?? "")})` : ""}`);
    await sleep(1000);
  }
});
if (!connected) await finish();

mcp = new Client({ name: "l6-canary", version: "1.0.0" });
await mcp.connect(
  new StdioClientTransport({
    command: tsxBin,
    args: ["--disable-warning=ExperimentalWarning", "src/bin/run-mcp-stdio-server.ts"],
    cwd: ROOT,
    env: { ...process.env, DATA_DIR: A_DIR, LOG_LEVEL: "warn" } as Record<string, string>,
    stderr: "ignore",
  }),
);
const text = `wa-mcp canary ${startedAt.toISOString().slice(0, 16).replace("T", " ")}`;
let outboxRow: Row | undefined;

const sent = await check("gửi một tin vào chat của chính mình qua MCP", async () => {
  // Daemon vừa nối có thể chưa nhận việc gửi ngay: thử lại vài lần khi nó báo chưa sẵn sàng
  const end = Date.now() + 60_000;
  for (;;) {
    const r = (await mcp!.callTool({ name: "send_message", arguments: { thread_id: selfThread, text } })) as { content: Array<{ text?: string }>; isError?: boolean };
    const out = r.content.map((c) => c.text ?? "").join(" ");
    if (!r.isError) break;
    // Câu của MCP là tiếng Anh (từ phase 3)
    if (/Read-only/i.test(out)) throw new Error("A đang Chỉ đọc - mở gửi tin cho A trên dashboard");
    if (!/not ready to send|listener is not active/i.test(out) || Date.now() > end) throw new Error(out.slice(0, 200));
    await sleep(5000);
  }
  outboxRow = await waitFor("hàng đợi báo đã gửi", 90_000, () => {
    const row = db.prepare("SELECT * FROM outbox WHERE text = ? ORDER BY id DESC LIMIT 1").get(text) as Row | undefined;
    if (row?.status === "failed") throw new Error(`gửi hỏng: ${String(row.error)}`);
    return row?.status === "sent" ? row : undefined;
  });
  return `mục #${String(outboxRow.id)}`;
});

if (sent) {
  await check("kho nhận lại đúng tin vừa gửi (đường nhận)", async () => {
    await waitFor("tin vừa gửi vào kho", 60_000, () => db.prepare("SELECT 1 FROM messages WHERE msg_id = ? AND is_self = 1").get(String(outboxRow!.sent_msg_id)));
  });
}
await check("khóa khẩn cấp không bật", async () => {
  const kill = getKillSwitch(db);
  if (kill.killed) throw new Error(`khóa khẩn cấp đang bật${kill.reason ? `: ${kill.reason.slice(0, 160)}` : ""}`);
});
await finish();

async function waitFor<T>(what: string, ms: number, fn: () => T | null | undefined | false): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`hết giờ chờ: ${what}`);
    await sleep(1000);
  }
}
