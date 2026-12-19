import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";

// Lệnh có sẵn của pnpm 11 (lấy từ pnpm.mjs): "pnpm <tên>" chạy lệnh của pnpm chứ KHÔNG chạy script cùng tên. Từng xảy
// ra: script "login" làm "pnpm login" mở trang đăng nhập npm thay vì liên kết WhatsApp.
const PNPM_BUILTINS = new Set("access add adduser approve-builds audit bin bugs c cache cat-file cat-index change ci clean clean-install completion config create dedupe deploy deprecate dislink dist-tag dist-tags dlx docs doctor env exec fetch find find-hash get home i ic ignored-builds import info init install install-clean install-test issues it la lane licenses link list ll ln login logout ls m multi outdated owner owners pack pack-app patch patch-commit patch-remove peers ping pkg prefix prune publish purge rb rebuild recursive remove repo restart rm root rt run run-script runtime s sbom se search self-update set set-script setup show ss stage star stars store team un undeprecate uni uninstall unlink unpublish unstar up update upgrade v version view whoami why with".split(" "));

describe("tên script trong package.json", () => {
  it("không trùng lệnh có sẵn của pnpm", () => {
    const scripts = Object.keys((JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf-8")) as { scripts: Record<string, string> }).scripts);
    assert.deepEqual(scripts.filter((s) => PNPM_BUILTINS.has(s)), []);
  });
});
