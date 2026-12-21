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
/** Như assert.ok nhưng chụp màn hình lúc hỏng để biết vì sao */
const check = async (cond: unknown, msg: string) => {
  if (cond) return;
  await shot(`loi-${msg.replace(/[^a-z0-9]+/gi, "-").slice(0, 40)}`);
  throw new Error(msg);
};

await send("Page.enable");
await send("Runtime.enable");

// 0. Ngôn ngữ: Chrome headless mặc định tiếng Anh -> chụp trang tạo mật khẩu bản tiếng Anh, rồi chọn tiếng Việt cho các
// bước dưới (chúng tìm nút / nhãn theo chữ tiếng Việt). Cuối bài có một lượt chụp lại bằng tiếng Anh.
await go(`${B}/login`);
await waitText("Create password");
await shot("00-en-create-password");
await evalJs(`(localStorage.setItem("kho.lang", "vi"), true)`);

// 1. Lần đầu: tạo mật khẩu dashboard
await go(`${B}/login`);
await waitText("Tạo mật khẩu");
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

// 3b. Tiếng Anh: đổi ngôn ngữ ngay trong menu bánh răng (không tải lại trang), chụp các màn chính của kho demo để soát chữ
// tràn / bị cắt, rồi về tiếng Việt cho các bước sau
await check(await evalJs<boolean>(`(() => { const b = document.querySelector('aside [aria-label="Cài đặt"]'); b?.click(); return !!b; })()`), "không thấy nút Cài đặt");
await sleep(300);
await check(await evalJs<boolean>(`(() => { const b = [...document.querySelectorAll('[role="menu"] button[lang="en"]')][0]; b?.click(); return !!b; })()`), "không thấy nút English trong menu");
await waitText("Conversations");
await shot("20-en-settings-menu");
assert.equal(await evalJs<string>(`localStorage.getItem("kho.lang")`), "en", "chọn English mà không lưu kho.lang");
await evalJs(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
await click("Nhóm Dự Án Mẫu");
await sleep(1500);
await shot("21-en-group-chat");
await evalJs(`document.querySelector('[aria-label="Conversation info"]')?.click()`);
await sleep(1200);
await shot("22-en-info-panel");
await evalJs(`document.querySelector('[aria-label="Search in conversation"]')?.click()`);
await sleep(800);
await shot("23-en-search-in-chat");
// Chữ kho tự sinh (cuộc gọi, nhãn trích dẫn sticker) phải hiện tiếng Anh
await evalJs(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
await check(await click("Trác Thị Khuê"), "không thấy hội thoại Trác Thị Khuê");
await sleep(1500);
await shot("21b-en-call-sticker-chat");
await check(!(await evalJs<boolean>(`/Cuộc gọi|Nhãn dán/.test(document.querySelector("main")?.innerText ?? document.body.innerText)`)), "khung chat tiếng Anh còn chữ cuộc gọi / sticker tiếng Việt");
await evalJs(`(localStorage.setItem("kho.lang", "vi"), true)`);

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
await waitText("Đang chạy");

// Bấm nút trong hộp xác nhận theo chữ - hộp trên cùng (Cài đặt cũng là role=dialog, nằm dưới)
const confirmDialog = (label: string) =>
  evalJs<boolean>(`(() => { const d = [...document.querySelectorAll('[role="dialog"]')].at(-1); const b = d && [...d.querySelectorAll("button")].find((x) => x.textContent.trim() === ${JSON.stringify(label)}); b?.click(); return !!b; })()`);
const api = <T,>(p: string) => evalJs<T>(`fetch(${JSON.stringify(p)}).then((r) => r.json())`);

// 6. Số mới Chỉ đọc -> mở gửi tin (có hộp xác nhận)
await check(await click("Mở gửi tin"), "không thấy nút Mở gửi tin");
await sleep(300);
await check(await confirmDialog("Mở gửi tin"), "không thấy hộp xác nhận Mở gửi tin");
await sleep(800);
await evalJs(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);

// 7. Lịch sử mẫu của WhatsApp giả đã vào kho; mở hội thoại, gửi một tin qua ô soạn
await go(`${B}/threads`);
await waitText("Lan (danh bạ)");
await click("Lan (danh bạ)");
await waitText("mai họp lúc 9h");
const TEXT = "Tin thử từ L4 " + Date.now().toString(36);
await evalJs(`document.querySelector('[aria-label="Nội dung tin nhắn"]').focus()`);
await send("Input.insertText", { text: TEXT });
await sleep(200);
await check(await evalJs<boolean>(`(() => { const b = document.querySelector('[aria-label="Gửi ngay"]'); b?.click(); return !!b; })()`), "không thấy nút Gửi ngay");
await waitText(TEXT);
const sentOk = async () => {
  for (let t = 0; t < 10_000; t += 250) {
    const out = await api<{ items: Array<{ text: string; status: string }> }>("/api/outbox?limit=20");
    const item = out.items?.find((i) => i.text === TEXT);
    if (item?.status === "sent") return true;
    await sleep(250);
  }
  return false;
};
await check(await sentOk(), "tin không tới trạng thái sent trong hàng đợi");
await shot("10-da-gui-tin");

// 8. Thả cảm xúc vào tin của Lan (nút hiện khi rê chuột)
const reacted = await evalJs<boolean>(`(() => {
  const b = [...document.querySelectorAll('[aria-label="Thả cảm xúc Thích"]')][0];
  b?.click();
  return !!b;
})()`);
await check(reacted, "không thấy nút Thả cảm xúc Thích");
await sleep(2500);
await shot("11-tha-cam-xuc");

// 9. Khóa khẩn cấp: bật trong Cài đặt, ô soạn báo đang khóa
await evalJs(`document.querySelector('[aria-label^="Tài khoản WhatsApp"]')?.click()`);
await sleep(800);
await check(await click("Khóa khẩn cấp"), "không thấy mục Khóa khẩn cấp");
await sleep(400);
await check(await click("Bấm để bật khóa"), "không thấy nút bật khóa");
await sleep(300);
await check(await confirmDialog("Bật khóa"), "không thấy hộp xác nhận Bật khóa");
await sleep(800);
await shot("12-khoa-khan-cap");
await evalJs(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
await sleep(500);
await waitText("Khóa khẩn cấp đang bật");
await shot("13-o-soan-khi-khoa");

// 10. Chuyển sang Chỉ đọc: ô soạn biến mất
await evalJs(`document.querySelector('[aria-label^="Tài khoản WhatsApp"]')?.click()`);
await sleep(800);
await check(await click("Chuyển sang Chỉ đọc"), "không thấy nút Chuyển sang Chỉ đọc");
await sleep(300);
await confirmDialog("Chuyển sang Chỉ đọc");
await sleep(800);
await evalJs(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
await waitText("chế độ Chỉ đọc");
assert.equal(await evalJs<boolean>(`!!document.querySelector('[aria-label="Nội dung tin nhắn"]')`), false, "Chỉ đọc mà vẫn có ô soạn");
await shot("14-chi-doc");

// 11. Tiếng Anh (số mới, Chỉ đọc): khung chat Chỉ đọc, hộp trình chiếu, màn hẹp
await evalJs(`(localStorage.setItem("kho.lang", "en"), true)`);
await go(`${B}/threads`);
await waitText("Lan (danh bạ)");
await click("Lan (danh bạ)");
await waitText("Read-only");
await shot("24-en-read-only-chat");
await evalJs(`document.querySelector('[aria-label^="Presentation mode"]')?.click()`);
await sleep(1000);
await shot("25-en-presentation-setup");
await evalJs(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
// Màn hẹp (điện thoại): thanh icon ở đáy có nhãn chữ
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await go(`${B}/threads`);
await waitText("Chats");
await shot("26-en-mobile-list");
await send("Emulation.clearDeviceMetricsOverride");

// 12. Tiếng Anh: Tổng quan, Hàng đợi, Cài đặt (Tài khoản WhatsApp, Kết nối AI, Gửi tin, Khóa khẩn cấp, Quản lý dữ liệu).
// Ở cuối bài, khung đôi khi kẹt "Loading..." (lượt hỏi /api/session đầu tiên không về): tải lại trang, tối đa 3 lần
const goAndWait = async (url: string, text: string) => {
  for (let attempt = 0; attempt < 3; attempt++) {
    await go(url);
    for (let t = 0; t < 10_000; t += 250) {
      if (await evalJs<boolean>(`document.body.innerText.includes(${JSON.stringify(text)})`)) return;
      await sleep(250);
    }
    console.log(`tải lại ${url} (chưa thấy "${text}")`);
  }
  await waitText(text, 1000);
};
await evalJs(`(localStorage.setItem("kho.lang", "en"), true)`);
await goAndWait(`${B}/overview`, "Messages by day");
await shot("30-en-overview");
await goAndWait(`${B}/outbox`, "Drafts, messages waiting to send");
await shot("31-en-outbox");
// Địa chỉ cũ /settings/kill-switch mở cửa sổ Cài đặt ở mục Khóa khẩn cấp (không phụ thuộc chữ ở thanh bên); rồi bấm từng mục
await goAndWait(`${B}/settings/kill-switch`, "Stop all sending right away");
for (const [menu, text, name] of [
  ["WhatsApp accounts", "Number in use", "32-en-settings-account"],
  ["AI connections (MCP)", "Connect with a token", "33-en-settings-mcp"],
  ["Sending and limits", "Sending settings", "34-en-settings-send"],
  ["Emergency stop", "Stop all sending right away", "35-en-settings-emergency-stop"],
  ["Sync and backup", "Sync read status to the phone", "36-en-settings-sync"],
  ["Data management", "Storage location", "37-en-settings-data"],
] as const) {
  await check(await click(menu), `không thấy mục ${menu}`);
  await waitText(text);
  await sleep(500);
  await shot(name);
}

console.log(`Xong: mọi bước đều đạt. Ảnh ở ${OUT}`);
process.exit(0);
