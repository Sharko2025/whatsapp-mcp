/**
 * File launchd (macOS): chạy thẳng `node` (đường dẫn tuyệt đối - launchd không có PATH của shell) với tsx, thư mục làm
 * việc = thư mục dự án. Hai kiểu:
 * - daemon (`pnpm autostart`): chạy khi đăng nhập; KeepAlive chỉ khi daemon thoát LỖI - `pnpm stop` (thoát 0) thì thôi.
 * - việc hằng ngày (`pnpm live:canary install`): chạy một lần mỗi ngày đúng giờ, không giữ sống.
 */
export const LAUNCHD_LABEL = "vn.pebsteel.wa-mcp";
export const CANARY_LAUNCHD_LABEL = "vn.pebsteel.wa-mcp.canary";

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type LaunchdJob = {
  nodePath: string;
  projectRoot: string;
  logFile: string;
  label?: string;
  /** File chạy, tính từ thư mục dự án. Mặc định: daemon */
  script?: string;
  /** Có = chạy mỗi ngày lúc giờ:phút này (giờ máy), không RunAtLoad / KeepAlive */
  daily?: { hour: number; minute: number };
  /** Biến môi trường thêm cho tiến trình */
  env?: Record<string, string>;
};

export function buildLaunchdPlist(o: LaunchdJob): string {
  const args = [o.nodePath, "--disable-warning=ExperimentalWarning", "--import", "tsx", o.script ?? "src/bin/run-archive-daemon.ts"];
  const env = Object.entries(o.env ?? {});
  const envBlock = env.length
    ? `  <key>EnvironmentVariables</key>
  <dict>
${env.map(([k, v]) => `    <key>${xml(k)}</key>\n    <string>${xml(v)}</string>`).join("\n")}
  </dict>
`
    : "";
  const runBlock = o.daily
    ? `  <key>StartCalendarInterval</key>
  <dict>
    <key>Hour</key>
    <integer>${o.daily.hour}</integer>
    <key>Minute</key>
    <integer>${o.daily.minute}</integer>
  </dict>
`
    : `  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <key>ThrottleInterval</key>
  <integer>30</integer>
`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${xml(o.label ?? LAUNCHD_LABEL)}</string>
  <key>ProgramArguments</key>
  <array>
${args.map((a) => `    <string>${xml(a)}</string>`).join("\n")}
  </array>
  <key>WorkingDirectory</key>
  <string>${xml(o.projectRoot)}</string>
${envBlock}${runBlock}  <key>ProcessType</key>
  <string>Background</string>
  <key>StandardOutPath</key>
  <string>${xml(o.logFile)}</string>
  <key>StandardErrorPath</key>
  <string>${xml(o.logFile)}</string>
</dict>
</plist>
`;
}
