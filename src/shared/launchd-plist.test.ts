import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildLaunchdPlist, CANARY_LAUNCHD_LABEL, LAUNCHD_LABEL } from "./launchd-plist.js";

describe("file launchd (pnpm autostart trên macOS)", () => {
  it("chạy node tuyệt đối + tsx trong thư mục dự án; chỉ tự bật lại khi thoát lỗi; thoát ký tự XML", () => {
    const p = buildLaunchdPlist({ nodePath: "/opt/node/bin/node", projectRoot: "/Users/a/My <Apps>/wa-mcp", logFile: "/Users/a/wa/logs/launchd.log" });
    assert.match(p, new RegExp(`<string>${LAUNCHD_LABEL}</string>`));
    assert.match(p, /<string>\/opt\/node\/bin\/node<\/string>\s*<string>--disable-warning=ExperimentalWarning<\/string>\s*<string>--import<\/string>\s*<string>tsx<\/string>\s*<string>src\/bin\/run-archive-daemon.ts<\/string>/);
    assert.match(p, /<key>WorkingDirectory<\/key>\s*<string>\/Users\/a\/My &lt;Apps&gt;\/wa-mcp<\/string>/);
    assert.match(p, /<key>SuccessfulExit<\/key>\s*<false\/>/);
    assert.match(p, /<key>RunAtLoad<\/key>\s*<true\/>/);
  });

  it("việc hằng ngày (canary): chạy đúng giờ, không RunAtLoad / KeepAlive, có biến môi trường", () => {
    const p = buildLaunchdPlist({
      nodePath: "/opt/node/bin/node",
      projectRoot: "/Users/a/wa-mcp",
      logFile: "/Users/a/wa-mcp/live-test-data/logs/canary.log",
      label: CANARY_LAUNCHD_LABEL,
      script: "e2e/live/canary.mts",
      daily: { hour: 9, minute: 5 },
      env: { LIVE_A_DIR: "/Users/a/wa-mcp/live-test-data/a" },
    });
    assert.match(p, new RegExp(`<string>${CANARY_LAUNCHD_LABEL.replace(/\./g, "\\.")}</string>`));
    assert.match(p, /<string>tsx<\/string>\s*<string>e2e\/live\/canary.mts<\/string>/);
    assert.match(p, /<key>StartCalendarInterval<\/key>\s*<dict>\s*<key>Hour<\/key>\s*<integer>9<\/integer>\s*<key>Minute<\/key>\s*<integer>5<\/integer>/);
    assert.match(p, /<key>LIVE_A_DIR<\/key>\s*<string>\/Users\/a\/wa-mcp\/live-test-data\/a<\/string>/);
    assert.doesNotMatch(p, /RunAtLoad|KeepAlive/);
  });
});

