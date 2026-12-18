// Chụp màn hình các trang OAuth qua Chrome headless (CDP), dùng harness ở 127.0.0.1:3399
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const B = "http://127.0.0.1:3399";
const OUT = process.argv[2]!;
fs.mkdirSync(OUT, { recursive: true });
const authorize = fs.readFileSync(new URL("./authorize-path.txt", import.meta.url), "utf8").trim();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "oauth-shots-"));
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new",
  "--remote-debugging-port=9333",
  `--user-data-dir=${profile}`,
  "--window-size=1280,900",
  "--hide-scrollbars",
  "about:blank",
]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let ws: WebSocket | undefined;
for (let i = 0; i < 40 && !ws; i += 1) {
  await sleep(250);
  try {
    const list = (await (await fetch("http://127.0.0.1:9333/json")).json()) as Array<{ type: string; webSocketDebuggerUrl: string }>;
    const page = list.find((t) => t.type === "page");
    if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
  } catch {
    /* chưa lên */
  }
}
await new Promise((r) => ws!.addEventListener("open", r, { once: true }));
let id = 0;
const pending = new Map<number, (v: unknown) => void>();
ws!.addEventListener("message", (e) => {
  const m = JSON.parse(String(e.data)) as { id?: number; result?: unknown };
  if (m.id && pending.has(m.id)) pending.get(m.id)!(m.result);
});
const send = (method: string, params: Record<string, unknown> = {}) =>
  new Promise<any>((r) => {
    id += 1;
    pending.set(id, r);
    ws!.send(JSON.stringify({ id, method, params }));
  });
const go = async (url: string) => {
  await send("Page.navigate", { url });
  await sleep(1500);
};
const evalJs = (expression: string) => send("Runtime.evaluate", { expression, awaitPromise: true });
const shot = async (name: string) => {
  const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(data, "base64"));
  console.log("chụp", name);
};
const click = (text: string) =>
  evalJs(`(() => { const b = [...document.querySelectorAll("button,a")].find((x) => x.textContent.includes(${JSON.stringify(text)})); b?.click(); return !!b; })()`);

await send("Page.enable");
await go(`${B}/gw/login?next=${encodeURIComponent(authorize)}`);
await shot("1-dang-nhap");
await go(`${B}/auth/dev?email=an.tran@pebsteel.com&next=${encodeURIComponent(authorize)}`);
await shot("2-chua-co-tai-khoan");
await go(`${B}/auth/logout`);
await go(`${B}/auth/dev?email=loi@pebsteel.com.vn&next=${encodeURIComponent(authorize)}`);
await shot("3-trang-dong-y");
// Chặn chuyển về chatgpt.com để chụp trang Đã kết nối
await evalJs(`window.location.assign = () => {}; true`);
await click("Cho phép");
await sleep(800);
await shot("4-da-ket-noi");
await go(`${B}/gw/oauth/error?reason=redirect&host=evil.example`);
await shot("5-loi");
await go(`${B}/admin`);
await click("Hệ thống");
await sleep(800);
await shot("8-quan-tri");
await click("Nhật ký");
await sleep(500);
await click("OAuth");
await sleep(800);
await shot("8b-nhat-ky-oauth");
chrome.kill();
process.exit(0);
