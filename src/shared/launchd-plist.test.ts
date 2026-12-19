import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildLaunchdPlist, LAUNCHD_LABEL } from "./launchd-plist.js";

describe("file launchd (pnpm autostart trên macOS)", () => {
  it("chạy node tuyệt đối + tsx trong thư mục dự án; chỉ tự bật lại khi thoát lỗi; thoát ký tự XML", () => {
    const p = buildLaunchdPlist({ nodePath: "/opt/node/bin/node", projectRoot: "/Users/a/My <Apps>/wa-mcp", logFile: "/Users/a/wa/logs/launchd.log" });
    assert.match(p, new RegExp(`<string>${LAUNCHD_LABEL}</string>`));
    assert.match(p, /<string>\/opt\/node\/bin\/node<\/string>\s*<string>--disable-warning=ExperimentalWarning<\/string>\s*<string>--import<\/string>\s*<string>tsx<\/string>\s*<string>src\/bin\/run-archive-daemon.ts<\/string>/);
    assert.match(p, /<key>WorkingDirectory<\/key>\s*<string>\/Users\/a\/My &lt;Apps&gt;\/wa-mcp<\/string>/);
    assert.match(p, /<key>SuccessfulExit<\/key>\s*<false\/>/);
    assert.match(p, /<key>RunAtLoad<\/key>\s*<true\/>/);
  });
});
