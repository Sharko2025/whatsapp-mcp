import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { en as authEn } from "./auth.en";
import { vi as authVi } from "./auth.vi";
import { en as chatEn } from "./chat.en";
import { vi as chatVi } from "./chat.vi";
import { en as composerEn } from "./composer.en";
import { vi as composerVi } from "./composer.vi";
import { en as layoutEn } from "./layout.en";
import { vi as layoutVi } from "./layout.vi";
import { en as searchEn } from "./search.en";
import { vi as searchVi } from "./search.vi";
import { en as sharedEn } from "./shared.en";
import { vi as sharedVi } from "./shared.vi";
import { en as threadsEn } from "./threads.en";
import { vi as threadsVi } from "./threads.vi";

/**
 * Dashboard phần A (khung, shared, hội thoại, đăng nhập). tsc đã bắt thiếu / thừa khóa; ở đây kiểm thêm: cùng bộ biến {…},
 * không để trống, và cặp số ít / số nhiều đủ đôi (tsc không thấy được).
 */
const CATALOGS: Array<[string, Record<string, string>, Record<string, string>]> = [
  ["auth", authEn, authVi],
  ["chat", chatEn, chatVi],
  ["composer", composerEn, composerVi],
  ["layout", layoutEn, layoutVi],
  ["search", searchEn, searchVi],
  ["dashboardShared", sharedEn, sharedVi],
  ["threads", threadsEn, threadsVi],
];
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("i18n dashboard phần A: từ điển en / vi khớp nhau", () => {
  for (const [name, en, vi] of CATALOGS) {
    it(name, () => {
      assert.deepEqual(Object.keys(vi).sort(), Object.keys(en).sort());
      for (const k of Object.keys(en)) {
        assert.ok(en[k]!.trim() && vi[k]!.trim(), `${name}.${k} trống`);
        assert.deepEqual(vars(vi[k]!), vars(en[k]!), `${name}.${k}: biến khác nhau`);
        if (k.endsWith("_one")) assert.ok(`${k.slice(0, -4)}_other` in en, `${name}.${k}: thiếu _other`);
        if (k.endsWith("_other") && `${k.slice(0, -6)}_one` in en) assert.ok(vars(en[k]!).includes("count"), `${name}.${k}: số nhiều cần {count}`);
      }
    });
  }
});
