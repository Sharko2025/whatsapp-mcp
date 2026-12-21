import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { en as outboxEn } from "./outbox.en";
import { vi as outboxVi } from "./outbox.vi";
import { en as overviewEn } from "./overview.en";
import { vi as overviewVi } from "./overview.vi";
import { en as settingsEn } from "./settings.en";
import { vi as settingsVi } from "./settings.vi";
import { en as settingsMcpEn } from "./settingsMcp.en";
import { vi as settingsMcpVi } from "./settingsMcp.vi";
import { en as settingsStorageEn } from "./settingsStorage.en";
import { vi as settingsStorageVi } from "./settingsStorage.vi";
import { en as whatsappAccountEn } from "./whatsappAccount.en";
import { vi as whatsappAccountVi } from "./whatsappAccount.vi";

/**
 * Từ điển dashboard phần B (Cài đặt, Tài khoản WhatsApp, Tổng quan, Hàng đợi). tsc đã bắt thiếu / thừa khóa; ở đây kiểm
 * thêm: cùng bộ biến {…}, không để trống, và khóa số nhiều đi đủ cặp _one / _other (tsc không thấy được).
 */
const CATALOGS: Array<[string, Record<string, string>, Record<string, string>]> = [
  ["outbox", outboxEn, outboxVi],
  ["overview", overviewEn, overviewVi],
  ["settings", settingsEn, settingsVi],
  ["settingsMcp", settingsMcpEn, settingsMcpVi],
  ["settingsStorage", settingsStorageEn, settingsStorageVi],
  ["whatsappAccount", whatsappAccountEn, whatsappAccountVi],
];
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("i18n dashboard (phần B): từ điển en / vi khớp nhau", () => {
  for (const [name, en, vi] of CATALOGS) {
    it(name, () => {
      assert.deepEqual(Object.keys(vi).sort(), Object.keys(en).sort());
      for (const k of Object.keys(en)) {
        assert.ok(en[k]!.trim() && vi[k]!.trim(), `${name}.${k} trống`);
        assert.deepEqual(vars(vi[k]!), vars(en[k]!), `${name}.${k}: biến khác nhau`);
        const plural = /^(.*)_(one|other)$/.exec(k);
        if (plural) {
          const pair = `${plural[1]}_${plural[2] === "one" ? "other" : "one"}`;
          assert.ok(pair in en, `${name}.${k}: thiếu ${pair}`);
          assert.ok(vars(en[k]!).includes("count"), `${name}.${k}: số nhiều phải có {count}`);
        }
      }
    });
  }
});
