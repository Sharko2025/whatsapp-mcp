// Tự chạy daemon mỗi khi đăng nhập macOS (launchd, chạy nền, không cửa sổ Terminal).
// Cách dùng: pnpm autostart install | uninstall | status
//   install   : đặt file ~/Library/LaunchAgents/vn.pebsteel.wa-mcp.plist và chạy daemon ngay (nếu chưa chạy)
//   uninstall : gỡ file đó và dừng daemon do launchd chạy
//   status    : đã cài chưa, daemon có đang chạy không
// Daemon thoát lỗi thì launchd bật lại sau 30 giây; `pnpm stop` (thoát bình thường) thì không.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveDataDir } from "../config/account-paths.js";
import { getEnv, PROJECT_ROOT } from "../config/env.js";
import { buildLaunchdPlist, LAUNCHD_LABEL } from "../shared/launchd-plist.js";
import { lockHolderPid } from "../shared/single-instance-lock.js";

if (process.platform !== "darwin") {
  console.error("Lệnh này dành cho macOS. Linux: dùng systemd --user chạy `pnpm start`; server: dùng Docker (xem deploy/RUNBOOK.md).");
  process.exit(1);
}

const env = getEnv();
const dataDir = resolveDataDir(env);
const plistFile = path.join(os.homedir(), "Library", "LaunchAgents", `${LAUNCHD_LABEL}.plist`);
const lockFile = path.join(dataDir, "daemon.lock");
const dashboardUrl = `http://127.0.0.1:${env.DASHBOARD_PORT}`;
const domain = `gui/${process.getuid!()}`;
const launchctl = (...args: string[]) => {
  try {
    execFileSync("launchctl", args, { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
};

function printStatus(): void {
  const pid = lockHolderPid(lockFile);
  console.log(`Tự chạy khi đăng nhập: ${fs.existsSync(plistFile) ? "ĐÃ CÀI" : "chưa cài"} (${plistFile})`);
  console.log(pid ? `Daemon: đang chạy (pid ${pid}) - dashboard ${dashboardUrl}` : "Daemon: không chạy");
}

const command = process.argv[2] ?? "status";
if (command === "install") {
  const pid = lockHolderPid(lockFile);
  if (pid) {
    console.error(`Daemon đang chạy (pid ${pid}) ngoài launchd. Chạy pnpm stop trước để launchd giữ daemon.`);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(plistFile), { recursive: true });
  fs.mkdirSync(path.join(dataDir, "logs"), { recursive: true });
  launchctl("bootout", `${domain}/${LAUNCHD_LABEL}`);
  fs.writeFileSync(plistFile, buildLaunchdPlist({ nodePath: process.execPath, projectRoot: PROJECT_ROOT, logFile: path.join(dataDir, "logs", "launchd.log") }));
  if (!launchctl("bootstrap", domain, plistFile)) {
    console.error(`launchctl bootstrap lỗi. Thử: launchctl bootstrap ${domain} ${plistFile}`);
    process.exit(1);
  }
  console.log(`Đã cài. Daemon chạy nền ngay và mỗi lần đăng nhập. Dashboard: ${dashboardUrl}`);
  console.log("Đổi phiên bản node (fnm / nvm) thì chạy lại pnpm autostart install.");
} else if (command === "uninstall") {
  launchctl("bootout", `${domain}/${LAUNCHD_LABEL}`);
  if (fs.existsSync(plistFile)) fs.rmSync(plistFile);
  console.log("Đã gỡ tự chạy và dừng daemon do launchd chạy.");
} else if (command === "status") {
  printStatus();
} else {
  console.error("Cách dùng: pnpm autostart install | uninstall | status");
  process.exit(1);
}
