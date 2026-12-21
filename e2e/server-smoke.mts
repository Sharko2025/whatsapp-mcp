// Chạy thử CHẾ ĐỘ SERVER trên máy bằng Docker thật: gateway + provisioner + container của một người dùng, đúng image sẽ
// đưa lên server. Đăng nhập giả (DEV_LOGIN, không qua Google). Không cần điện thoại: bước liên kết chỉ kiểm container
// lấy được mã QR thật từ WhatsApp rồi thôi.
//
//   pnpm e2e:server            build image wa-mcp:current, chạy cả luồng, dọn sạch
//   pnpm e2e:server -- --keep  giữ lại các container để xem tay (dọn: lệnh in ra cuối)
//
// Kiểm: gateway sống ở 127.0.0.1:3161; admin tạo người dùng -> provisioner tạo container wamcp-u<n> + volume
// wamcp-data-u<n> có nhãn wa-mcp.instance; người dùng vào dashboard của mình qua gateway; người khác không vào được;
// liên kết WhatsApp ra mã QR thật; tạo token MCP (wmcp_...) và gọi /mcp qua gateway; địa chỉ OAuth; tạm dừng / chạy lại /
// khởi động lại / xóa kèm dữ liệu.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ROOT, sleep } from "./live/live-account.mjs";

const KEEP = process.argv.includes("--keep");
const BASE = "http://127.0.0.1:3161";
const COMPOSE = ["compose", "-f", "docker-compose.gateway-dev.yml"];
const ADMIN = "loi@pebsteel.com.vn";
const USER = `smoke-${crypto.randomBytes(3).toString("hex")}@pebsteel.com.vn`;
const OTHER = `other-${crypto.randomBytes(3).toString("hex")}@pebsteel.com.vn`;
const env = { ...process.env, DEV_SESSION_SECRET: crypto.randomBytes(32).toString("hex"), DEV_PROVISIONER_SECRET: crypto.randomBytes(32).toString("hex") };

const docker = (...args: string[]) => execFileSync("docker", args, { cwd: ROOT, env, encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const dockerOk = (...args: string[]) => spawnSync("docker", args, { cwd: ROOT, env, encoding: "utf-8" }).status === 0;

type Step = { name: string; ok: boolean; detail?: string };
const steps: Step[] = [];
async function step(name: string, fn: () => Promise<string | void>): Promise<void> {
  try {
    const detail = await fn();
    steps.push({ name, ok: true });
    console.log(`  ✓ ${name}${detail ? `: ${detail}` : ""}`);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    steps.push({ name, ok: false, detail });
    console.log(`  ✗ ${name}: ${detail}`);
  }
}
async function until<T>(what: string, ms: number, fn: () => Promise<T | null | undefined | false> | T | null | undefined | false): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`hết giờ chờ: ${what}`);
    await sleep(1000);
  }
}

/** Một "trình duyệt": giữ cookie phiên của một email */
function browser() {
  let cookie = "";
  const call = async (p: string, init: { method?: string; body?: unknown } = {}) => {
    const res = await fetch(`${BASE}${p}`, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"),
      redirect: "manual",
      headers: { cookie, origin: BASE, ...(init.body === undefined ? {} : { "content-type": "application/json" }) },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    for (const c of res.headers.getSetCookie()) {
      const pair = c.split(";")[0]!;
      const name = pair.split("=")[0]!;
      cookie = [...cookie.split("; ").filter((x) => x && !x.startsWith(`${name}=`)), pair].join("; ");
    }
    return res;
  };
  const login = async (email: string) => {
    const r = await call(`/auth/dev?email=${encodeURIComponent(email)}&next=/`);
    assert.ok([200, 302, 303].includes(r.status), `đăng nhập giả ${email}: ${r.status}`);
  };
  const json = async <T,>(p: string, init: { method?: string; body?: unknown } = {}) => {
    const r = await call(p, init);
    const text = await r.text();
    if (!r.ok) throw new Error(`${init.method ?? (init.body === undefined ? "GET" : "POST")} ${p} -> ${r.status}: ${text.slice(0, 200)}`);
    return JSON.parse(text) as T;
  };
  return { call, login, json };
}

let instanceId = "";
function cleanup(): void {
  if (KEEP) {
    console.log("\nGiữ lại để xem tay. Dọn bằng:");
    console.log("  docker compose -f docker-compose.gateway-dev.yml down -v; docker rm -f $(docker ps -aq -f label=wa-mcp.instance); docker volume rm $(docker volume ls -q -f label=wa-mcp.instance)");
    return;
  }
  spawnSync("docker", [...COMPOSE, "down", "-v"], { cwd: ROOT, env, stdio: "ignore" });
  const ids = spawnSync("docker", ["ps", "-aq", "-f", "label=wa-mcp.instance"], { encoding: "utf-8" }).stdout.trim().split("\n").filter(Boolean);
  if (ids.length) spawnSync("docker", ["rm", "-f", ...ids], { stdio: "ignore" });
  const vols = spawnSync("docker", ["volume", "ls", "-q", "-f", "label=wa-mcp.instance"], { encoding: "utf-8" }).stdout.trim().split("\n").filter(Boolean);
  if (vols.length) spawnSync("docker", ["volume", "rm", ...vols], { stdio: "ignore" });
}

// ---------- dựng ----------
console.log("Chế độ server trên Docker (bản chạy thử trên máy)");
if (dockerOk("ps", "-a", "--format", "{{.Names}}") && docker("ps", "-a", "--format", "{{.Names}}").split("\n").some((n) => /^(wa-gateway|wamcp-)/.test(n))) {
  console.error("Đã có container wa-gateway / wamcp-* trên máy (lần chạy trước?). Dọn trước rồi chạy lại - lệnh dọn ở đầu docker-compose.gateway-dev.yml.");
  process.exit(1);
}
console.log("• build image wa-mcp:current (vài phút lần đầu)…");
// Dấu phiên bản như khi deploy (RUNBOOK bước 2): trang Quản trị hiện mã commit của từng container
const REVISION = spawnSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf-8" }).stdout.trim() || "dev";
const build = spawnSync(
  "docker",
  ["build", "-q", "-t", "wa-mcp:current", "--build-arg", `APP_REVISION=${REVISION}`, "--build-arg", `APP_BUILT_AT=${new Date().toISOString()}`, "."],
  { cwd: ROOT, env, encoding: "utf-8" },
);
if (build.status !== 0) {
  console.error(build.stderr.slice(-2000));
  process.exit(1);
}
process.on("exit", cleanup);
process.on("SIGINT", () => process.exit(130));
docker(...COMPOSE, "up", "-d");

await step("gateway sống ở 127.0.0.1:3161", async () => {
  const r = await until("healthz", 90_000, async () => {
    try {
      const res = await fetch(`${BASE}/healthz`);
      return res.ok ? ((await res.json()) as { version?: string }) : null;
    } catch {
      return null;
    }
  });
  return `phiên bản ${r.version ?? "?"}`;
});

const admin = browser();
const user = browser();
const other = browser();

await step("admin tạo người dùng -> provisioner tạo container + volume đúng tên, có nhãn", async () => {
  await admin.login(ADMIN);
  const r = await admin.json<{ ok: boolean; instanceId: string }>("/gw/api/admin/users", { body: { email: USER } });
  instanceId = r.instanceId;
  assert.match(instanceId, /^u\d+$/);
  const label = docker("inspect", "-f", '{{index .Config.Labels "wa-mcp.instance"}}', `wamcp-${instanceId}`);
  assert.equal(label, instanceId, "container phải có nhãn wa-mcp.instance");
  assert.ok(dockerOk("volume", "inspect", `wamcp-data-${instanceId}`), `thiếu volume wamcp-data-${instanceId}`);
  return `wamcp-${instanceId}`;
});

await step("Quản trị thấy phiên bản container (mã commit, cùng bản mới nhất)", async () => {
  const ov = await admin.json<{
    build: { revision: string | null };
    latestImage: { revision: string | null } | null;
    users: Array<{ email: string; stats: { build: { revision: string | null }; current: boolean | null } | null }>;
  }>("/gw/api/admin/overview");
  const u = ov.users.find((x) => x.email === USER);
  assert.equal(ov.build.revision, REVISION, "gateway có dấu build");
  assert.equal(ov.latestImage?.revision, REVISION, "provisioner đọc được bản mới nhất");
  assert.equal(u?.stats?.build.revision, REVISION, "container người dùng mang dấu build");
  assert.equal(u?.stats?.current, true);
  return REVISION.slice(0, 7);
});

await step("người dùng vào dashboard của mình qua gateway", async () => {
  await user.login(USER);
  const s = await until("container trả /api/session", 120_000, async () => {
    const r = await user.call("/api/session");
    return r.ok ? ((await r.json()) as { state: string }) : null;
  });
  return `trạng thái WhatsApp: ${s.state}`;
});

await step("người khác (chưa có tài khoản) không vào được dashboard của người dùng", async () => {
  await other.login(OTHER);
  const r = await other.call("/api/session");
  assert.ok(r.status >= 300, `người lạ nhận ${r.status}`);
  return `bị chặn (${r.status})`;
});

await step("liên kết WhatsApp: container lấy được mã QR thật", async () => {
  await user.json("/api/session/link", { body: {} });
  const s = await until("mã QR", 60_000, async () => {
    const x = await user.json<{ state: string; qrImageBase64: string | null; lastError: string | null }>("/api/session");
    if (x.lastError) throw new Error(x.lastError);
    return x.state === "qr_pending" && x.qrImageBase64 ? x : null;
  });
  return `QR ${Math.round((s.qrImageBase64!.length * 3) / 4 / 1024)} KB (không quét - chỉ kiểm container nói chuyện được với WhatsApp)`;
});

await step("token MCP (wmcp_) + gọi /mcp qua gateway", async () => {
  const t = await user.json<{ token: string }>("/api/mcp/tokens", { body: { name: "smoke", days: 30 } });
  assert.match(t.token, new RegExp(`^wmcp_${instanceId}_`));
  const client = new Client({ name: "server-smoke", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), { requestInit: { headers: { authorization: `Bearer ${t.token}` } } }));
  const tools = await client.listTools();
  assert.ok(tools.tools.some((x) => x.name === "list_threads"), "thiếu tool list_threads");
  // Chưa liên kết số nào (bước trước không quét QR): tool phải trả lời nhắc liên kết, không phải lỗi hệ thống
  const r = (await client.callTool({ name: "sync_status", arguments: {} })) as { isError?: boolean; content: Array<{ text?: string }> };
  const said = r.content.map((c) => c.text ?? "").join(" ");
  assert.match(said, /Chưa có số WhatsApp nào/, `sync_status trả lời lạ: ${said.slice(0, 200)}`);
  await client.close();
  const bad = await fetch(`${BASE}/mcp`, { method: "POST", headers: { authorization: `Bearer wmcp_${instanceId}_${"A".repeat(43)}`, "content-type": "application/json" }, body: "{}" });
  assert.equal(bad.status, 401, "token sai phải bị 401");
  return `${tools.tools.length} tool`;
});

await step("địa chỉ OAuth (ChatGPT / Claude)", async () => {
  const oauth = await fetch(`${BASE}/.well-known/oauth-protected-resource/mcp-oauth`);
  assert.equal(oauth.status, 200);
  assert.ok(((await oauth.json()) as { authorization_servers?: unknown }).authorization_servers, "thiếu authorization_servers");
  const plain = (await (await fetch(`${BASE}/.well-known/oauth-protected-resource/mcp`)).json()) as { authorization_servers?: unknown };
  assert.equal(plain.authorization_servers, undefined, "/mcp không được quảng cáo OAuth");
  assert.equal((await fetch(`${BASE}/.well-known/oauth-authorization-server`)).status, 404);
});

const state = () => docker("inspect", "-f", "{{.State.Status}}", `wamcp-${instanceId}`);
await step("tạm dừng / chạy lại / khởi động lại (giữ dữ liệu)", async () => {
  const e = encodeURIComponent(USER);
  await admin.json(`/gw/api/admin/users/${e}/pause`, { body: {} });
  assert.equal(state(), "exited");
  await admin.json(`/gw/api/admin/users/${e}/resume`, { body: {} });
  assert.equal(state(), "running");
  const before = docker("inspect", "-f", "{{.Id}}", `wamcp-${instanceId}`);
  await admin.json(`/gw/api/admin/users/${e}/restart`, { body: {} });
  assert.notEqual(docker("inspect", "-f", "{{.Id}}", `wamcp-${instanceId}`), before, "khởi động lại phải tạo container mới");
  const tokens = await until("dashboard lên lại sau khởi động lại", 120_000, async () => {
    const r = await user.call("/api/mcp/tokens");
    return r.ok ? ((await r.json()) as { tokens: unknown[] }) : null;
  });
  assert.equal(tokens.tokens.length, 1, "token tạo trước khi khởi động lại phải còn (dữ liệu giữ nguyên)");
});

await step("xóa người dùng kèm dữ liệu -> container + volume biến mất", async () => {
  await admin.json(`/gw/api/admin/users/${encodeURIComponent(USER)}/delete`, { body: { confirm: USER, deleteData: true } });
  assert.ok(!dockerOk("inspect", `wamcp-${instanceId}`), "container còn");
  assert.ok(!dockerOk("volume", "inspect", `wamcp-data-${instanceId}`), "volume còn");
});

const failed = steps.filter((s) => !s.ok);
console.log(`\n${steps.length - failed.length}/${steps.length} bước đạt${failed.length ? ` - hỏng: ${failed.map((s) => s.name).join("; ")}` : ""}`);
process.exit(failed.length ? 1 : 0);
