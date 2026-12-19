// Liên kết một số WhatsApp ngay trong terminal (máy không mở được dashboard, hoặc server qua SSH).
// Cách dùng:
//   pnpm wa:login                  mã QR hiện trong terminal: WhatsApp trên điện thoại > Thiết bị liên kết > Liên kết thiết bị
//   pnpm wa:login -- 84901234567   mã ghép 8 ký tự thay cho QR (số có mã nước, không dấu +)
//   Mã QR in đen trên nền trắng (terminal tối vẫn quét được); trên macOS còn mở thêm trang QR trong trình duyệt
//   (thêm --no-browser để tắt).
// Daemon phải đang TẮT (pnpm stop): mỗi thư mục data chỉ một tiến trình giữ phiên WhatsApp. Daemon đang chạy thì liên
// kết trên dashboard (Cài đặt > Tài khoản WhatsApp).
// Liên kết xong lệnh dừng NGAY, chưa nhận tin: lịch sử điện thoại gửi đến ở lần nối đầu tiên của `pnpm start`.
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { loadOrImportAccountRegistry } from "../accounts/load-or-import-account-registry.js";
import { setActiveAccountId, upsertAccountByUid, writeAccountRegistry } from "../accounts/account-registry.js";
import { accountPaths, resolveDataDir } from "../config/account-paths.js";
import { loadOrCreateAppSecrets } from "../config/app-secrets-store.js";
import { getEnv } from "../config/env.js";
import { createLogger } from "../shared/logger.js";
import { lockHolderPid } from "../shared/single-instance-lock.js";
import { qrHtmlPage, qrMatrix, terminalQr } from "../shared/terminal-qr.js";
import { BaileysConnector } from "../whatsapp/baileys-connection.js";
import { removeAuthFile } from "../whatsapp/encrypted-auth-store.js";
import { jidUser } from "../whatsapp/jid.js";

const env = getEnv();
const dataDir = resolveDataDir(env);
fs.mkdirSync(dataDir, { recursive: true });

const pid = lockHolderPid(path.join(dataDir, "daemon.lock"));
if (pid) {
  console.error(`Daemon đang chạy (pid ${pid}). Liên kết trên dashboard (Cài đặt > Tài khoản WhatsApp), hoặc chạy pnpm stop rồi thử lại.`);
  process.exit(1);
}

const phone = process.argv.slice(2).find((a) => /\d/.test(a))?.replace(/\D/g, "");
if (phone !== undefined && !/^\d{8,15}$/.test(phone)) {
  console.error("Số điện thoại cần 8-15 chữ số, có mã nước, vd 84901234567.");
  process.exit(1);
}

const log = createLogger({ name: "login", level: "warn", logFile: path.join(dataDir, "logs", "login.log") });
const { secrets } = loadOrCreateAppSecrets(dataDir, env.CREDENTIALS_ENCRYPTION_KEY);
const linkingDir = path.join(dataDir, "linking");
fs.mkdirSync(linkingDir, { recursive: true });
const linkFile = path.join(linkingDir, `${crypto.randomUUID()}.db`);
// Trang dự phòng: cùng mã QR, mở trong trình duyệt (terminal nào không quét được vẫn dùng được). Xóa khi xong / hủy
const qrPage = path.join(linkingDir, "qr.html");
const noBrowser = process.argv.includes("--no-browser");
let pageOpened = false;
const dropQrPage = () => fs.rmSync(qrPage, { force: true });

const connector = new BaileysConnector({ log, reconnectBaseMs: 2000, reconnectMaxMs: 30_000, baileysLogLevel: env.BAILEYS_LOG_LEVEL });
let qrCount = 0;
const flow = connector.link({
  authFile: linkFile,
  keyHex: secrets.credentialsKeyHex,
  phone,
  onEvent: (e) => {
    if (e.type === "qr") {
      if (++qrCount > 6) {
        console.error("\nMã QR hết hạn 6 lần - chạy lại lệnh khi sẵn sàng quét.");
        flow.abort();
        return;
      }
      fs.writeFileSync(qrPage, qrHtmlPage(e.qr), { mode: 0o600 });
      if (!pageOpened && !noBrowser && process.platform === "darwin") {
        pageOpened = true;
        execFile("open", [qrPage], () => undefined);
      }
      console.clear();
      console.log(terminalQr(qrMatrix(e.qr)));
      console.log("Quét bằng WhatsApp trên điện thoại: Cài đặt > Thiết bị liên kết > Liên kết thiết bị. Mã đổi khoảng 20 giây một lần.");
      console.log(`Không quét được? Mở mã trong trình duyệt: file://${qrPage}  - hoặc dùng mã ghép: pnpm wa:login -- <số có mã nước>`);
    } else if (e.type === "pairing_code") {
      console.log(`\nMã ghép: ${e.code.slice(0, 4)}-${e.code.slice(4)}`);
      console.log("Trên điện thoại: Thiết bị liên kết > Liên kết thiết bị > Liên kết bằng số điện thoại, rồi nhập mã trên.");
    } else if (e.type === "linked") {
      dropQrPage();
      console.log("\nĐiện thoại đã xác nhận.");
    }
  },
});
// Ctrl+C, đóng cửa sổ terminal, hay bị dừng: bỏ khóa đang liên kết dở + trang QR
for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]] as const) {
  process.on(signal, () => {
    flow.abort();
    removeAuthFile(linkFile);
    dropQrPage();
    console.log("\nĐã hủy.");
    process.exit(code);
  });
}

try {
  const device = await flow.done.finally(dropQrPage);
  if (!device) {
    removeAuthFile(linkFile);
    process.exit(1);
  }
  const uid = jidUser(device.selfJid);
  const { registry, account, isNew } = upsertAccountByUid(loadOrImportAccountRegistry(dataDir), uid, new Date().toISOString());
  const paths = accountPaths(dataDir, account.id);
  fs.mkdirSync(paths.root, { recursive: true });
  removeAuthFile(paths.credentialsFile);
  for (const suffix of ["", "-wal", "-shm"]) if (fs.existsSync(linkFile + suffix)) fs.renameSync(linkFile + suffix, paths.credentialsFile + suffix);
  writeAccountRegistry(dataDir, setActiveAccountId(registry, account.id));
  console.log(isNew ? `Đã liên kết số mới +${uid} (Chỉ đọc - mở gửi tin trên dashboard khi cần).` : `Đã liên kết lại số +${uid}.`);
  console.log("Chạy pnpm start để bắt đầu lưu tin (lịch sử từ điện thoại tới ở lần nối đầu tiên).");
  setTimeout(() => process.exit(0), 300);
} catch (err) {
  removeAuthFile(linkFile);
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}
