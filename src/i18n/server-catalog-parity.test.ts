import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { en as archiveDisplayEn } from "./archive-display.en.js";
import { vi as archiveDisplayVi } from "./archive-display.vi.js";
import { en as dashboardApiEn } from "./dashboard-api.en.js";
import { vi as dashboardApiVi } from "./dashboard-api.vi.js";
import { en as outboxEn } from "./outbox.en.js";
import { vi as outboxVi } from "./outbox.vi.js";
import { en as sessionEn } from "./session.en.js";
import { vi as sessionVi } from "./session.vi.js";

/**
 * Như src/shared/i18n/catalog-parity.test.ts, cho các namespace phía server của app người dùng (tách file để không đụng
 * danh sách của giao diện web). tsc đã bắt thiếu / thừa khóa; ở đây kiểm cùng bộ biến {…} và không để trống.
 */
const CATALOGS: Array<[string, Record<string, string>, Record<string, string>]> = [
  ["dashboardApi", dashboardApiEn, dashboardApiVi],
  ["archiveDisplay", archiveDisplayEn, archiveDisplayVi],
  ["outbox", outboxEn, outboxVi],
  ["session", sessionEn, sessionVi],
];
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("i18n server: từ điển en / vi khớp nhau", () => {
  for (const [name, en, vi] of CATALOGS) {
    it(name, () => {
      assert.deepEqual(Object.keys(vi).sort(), Object.keys(en).sort());
      for (const k of Object.keys(en)) {
        assert.ok(en[k]!.trim() && vi[k]!.trim(), `${name}.${k} trống`);
        assert.deepEqual(vars(vi[k]!), vars(en[k]!), `${name}.${k}: biến khác nhau`);
      }
    });
  }

  it("câu đã lưu của outbox / session: mỗi mẫu có chữ cố định (để dòng trong DB khớp đúng một khóa)", () => {
    for (const [name, en, vi] of CATALOGS.slice(2)) {
      for (const dict of [en, vi]) for (const [k, v] of Object.entries(dict)) assert.ok(v.replace(/\{\w+\}/g, "").trim().length >= 3, `${name}.${k}`);
    }
  });
});
