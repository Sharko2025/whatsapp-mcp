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
  "--window-size=1280,2300",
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

const openMcp = async () => {
  await click("Kết nối AI (MCP)");
  await sleep(1500);
  await evalJs(`(() => { const d = document.querySelector('[role="dialog"]') ?? document.body; for (const el of [d, ...d.querySelectorAll("*")]) { const cs = getComputedStyle(el); if (/(auto|scroll|hidden)/.test(cs.overflowY)) { el.style.overflow = "visible"; } if (cs.maxHeight !== "none") el.style.maxHeight = "none"; if (el !== d && /(vh|px)/.test(el.style.height || "")) el.style.height = "auto"; } d.style.height = "auto"; d.style.position = "absolute"; d.style.top = "10px"; return true; })()`);
  await sleep(500);
};
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 2300, deviceScaleFactor: 1, mobile: false });
await go(`${B}/auth/dev?email=loi@pebsteel.com.vn&next=${encodeURIComponent("/settings/mcp")}`);
await sleep(2500);
await openMcp();
await shot("9-ket-noi-ai");
// 9b: tạo token
await evalJs(`(() => { const i = document.querySelector('input[placeholder^="vd: Claude Desktop"]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, "Claude Code - laptop"); i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
await sleep(300);
await evalJs(`(() => { const b = [...document.querySelectorAll("button[type=submit]")].find((x) => x.textContent.includes("Tạo token")); b?.click(); return !!b; })()`);
await sleep(1500);
await evalJs(`(() => { const b = [...document.querySelectorAll("[role=tab]")].find((x) => x.textContent.trim() === "ChatGPT Desktop"); b?.click(); return !!b; })()`);
await sleep(500);
await shot("9b-vua-tao-token");
// 9c: IT tắt OAuth
await evalJs(`fetch("/gw/api/admin/oauth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled: false }) }).then((r) => r.status)`);
await go(`${B}/settings/mcp`);
await sleep(2500);
await openMcp();
await shot("9c-oauth-tat");
await evalJs(`fetch("/gw/api/admin/oauth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled: true }) }).then((r) => r.status)`);
chrome.kill();
process.exit(0);
