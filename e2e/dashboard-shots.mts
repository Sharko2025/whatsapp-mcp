// Tầng L4: chạy daemon THẬT trên WhatsApp GIẢ (WHATSAPP_FAKE=true) với kho demo, lái Chrome headless qua CDP đi các luồng
// chính của dashboard và chụp màn hình (sáng + tối). Không cần số điện thoại, không mạng ngoài.
// Cách dùng: pnpm e2e:shots [thư-mục-ảnh]   (mặc định ./e2e-shots, đã nằm trong .gitignore)
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);
const OUT = path.resolve(process.argv[2] ?? path.join(ROOT, "e2e-shots"));
const PORT = 3297;
const B = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PASSWORD = "mat-khau-thu-l4";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

fs.mkdirSync(OUT, { recursive: true });
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "wa-l4-"));
const env = { ...process.env, DATA_DIR: dataDir, WHATSAPP_FAKE: "true", DASHBOARD_PORT: String(PORT), LOG_LEVEL: "warn", SEND_SINGLE_MIN_GAP_SECONDS: "0" };
const tsx = path.join(ROOT, "node_modules", ".bin", "tsx");

const seeded = spawnSync(tsx, ["src/bin/seed-demo-archive.ts"], { cwd: ROOT, env, encoding: "utf-8" });
assert.equal(seeded.status, 0, seeded.stderr);

const procs: ChildProcess[] = [];
const daemon = spawn(tsx, ["src/bin/run-archive-daemon.ts"], { cwd: ROOT, env, stdio: ["ignore", "inherit", "inherit"] });
procs.push(daemon);
const cleanup = () => {
  for (const p of procs) p.kill("SIGTERM");
  fs.rmSync(dataDir, { recursive: true, force: true });
};
process.on("exit", cleanup);

for (let i = 0; i < 80; i++) {
  try {
    if ((await fetch(`${B}/api/me`)).status < 500) break;
  } catch {
    /* chưa lên */
  }
  await sleep(250);
}

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "wa-l4-chrome-"));
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9334", `--user-data-dir=${profile}`, "--window-size=1366,900", "--hide-scrollbars", "about:blank"]);
procs.push(chrome);
let ws: WebSocket | undefined;
for (let i = 0; i < 40 && !ws; i++) {
  await sleep(250);
  try {
    const list = (await (await fetch("http://127.0.0.1:9334/json")).json()) as Array<{ type: string; webSocketDebuggerUrl: string }>;
    const page = list.find((t) => t.type === "page");
    if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
  } catch {
    /* chưa lên */
  }
}
assert.ok(ws, "Chrome không mở được cổng CDP");
await new Promise((r) => ws!.addEventListener("open", r, { once: true }));
let seq = 0;
const pending = new Map<number, (v: unknown) => void>();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(String(e.data)) as { id?: number; result?: unknown };
  if (m.id && pending.has(m.id)) pending.get(m.id)!(m.result);
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const send = (method: string, params: Record<string, unknown> = {}) => new Promise<any>((r) => (pending.set(++seq, r), ws!.send(JSON.stringify({ id: seq, method, params }))));
const evalJs = async <T,>(expression: string): Promise<T> => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value as T;
const go = async (url: string) => (await send("Page.navigate", { url }), await sleep(1500));
const waitText = async (text: string, ms = 8000) => {
  for (let t = 0; t < ms; t += 200) {
    if (await evalJs<boolean>(`document.body.innerText.includes(${JSON.stringify(text)})`)) return;
    await sleep(200);
  }
  await shot(`loi-khong-thay-${text.replace(/[^a-z0-9]+/gi, "-")}`);
  throw new Error(`Không thấy chữ "${text}" trên trang (xem ảnh lỗi)`);
};
const click = (text: string) =>
  evalJs<boolean>(`(() => { const b = [...document.querySelectorAll("button,a,[role=button]")].find((x) => x.textContent.trim().includes(${JSON.stringify(text)})); b?.click(); return !!b; })()`);
const shot = async (name: string) => {
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(data, "base64"));
  console.log("chụp", name);
};
const typeInto = (selector: string, value: string) =>
  evalJs(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set; set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);

await send("Page.enable");
await send("Runtime.enable");

// 1. Lần đầu: tạo mật khẩu dashboard
await go(`${B}/login`);
await shot("01-tao-mat-khau");
const pw = await evalJs<number>(`document.querySelectorAll("input[type=password]").length`);
assert.ok(pw >= 1, "không thấy ô mật khẩu");
await evalJs(`(() => { for (const el of document.querySelectorAll("input[type=password]")) { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, ${JSON.stringify(PASSWORD)}); el.dispatchEvent(new Event("input", { bubbles: true })); } return true; })()`);
await sleep(400);
await evalJs(`document.querySelector("form button[type=submit]")?.click()`);
await sleep(2000);
await shot("01b-sau-tao-mat-khau");

// 2. Kho demo: danh sách hội thoại + một hội thoại nhóm (thông báo nhóm, nhắc tên, bình chọn, vị trí, cảm xúc)
await go(`${B}/threads`);
await waitText("Nhóm Dự Án Mẫu");
await shot("02-danh-sach-hoi-thoai");
await click("Nhóm Dự Án Mẫu");
await sleep(1500);
await shot("03-hoi-thoai-nhom");
await click("Hội bạn cấp 3");
await sleep(1200);
await shot("04-hoi-thoai-nhom-2");

// 3. Giao diện tối
await evalJs(`(localStorage.setItem("wa-archive-theme", "dark"), document.documentElement.classList.add("dark"), true)`);
await sleep(600);
await shot("05-toi");
await evalJs(`(localStorage.setItem("wa-archive-theme", "light"), document.documentElement.classList.remove("dark"), true)`);

// 4. Tổng quan
await go(`${B}/overview`);
await sleep(1500);
await shot("06-tong-quan");

// 5. Tài khoản WhatsApp: liên kết (bản giả tự xong ngay) -> số mới Chỉ đọc
await go(`${B}/threads`);
await sleep(800);
// Avatar số đang dùng ở đầu thanh bên mở Cài đặt > Tài khoản WhatsApp
await evalJs(`document.querySelector('[aria-label^="Tài khoản WhatsApp"]')?.click()`);
await sleep(1200);
await shot("07-tai-khoan");
const linkStarted = (await click("Liên kết số khác")) || (await click("Liên kết"));
assert.ok(linkStarted, "không thấy nút Liên kết");
await sleep(600);
await shot("08-chon-cach-lien-ket");
assert.ok(await click("Liên kết bằng mã QR"), "không thấy nút Liên kết bằng mã QR");
await sleep(3000);
await shot("09-sau-lien-ket");
const session = (await (await fetch(`${B}/api/session`, { headers: { cookie: await evalJs<string>("document.cookie") } })).json().catch(() => null)) as { state?: string } | null;
console.log("phiên sau liên kết:", session?.state ?? "(không đọc được qua cookie httpOnly - xem ảnh 09)");

console.log(`Xong. Ảnh ở ${OUT}`);
process.exit(0);
