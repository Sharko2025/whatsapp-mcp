import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { en as accessEn } from "../../../gateway-web/src/i18n/access.en.js";
import { vi as accessVi } from "../../../gateway-web/src/i18n/access.vi.js";
import { en as adminEn } from "../../../gateway-web/src/i18n/admin.en.js";
import { vi as adminVi } from "../../../gateway-web/src/i18n/admin.vi.js";
import { en as logEn } from "../../gateway/i18n/log.en.js";
import { vi as logVi } from "../../gateway/i18n/log.vi.js";
import { en as serverEn } from "../../gateway/i18n/server.en.js";
import { vi as serverVi } from "../../gateway/i18n/server.vi.js";
import { en as commonEn } from "./common.en.js";
import { vi as commonVi } from "./common.vi.js";

/** tsc đã bắt thiếu / thừa khóa; ở đây kiểm thêm: cùng bộ biến {…} và không để trống (tsc không thấy được) */
const CATALOGS: Array<[string, Record<string, string>, Record<string, string>]> = [
  ["common", commonEn, commonVi],
  ["gatewayServer", serverEn, serverVi],
  ["gatewayLog", logEn, logVi],
  ["gatewayAccess", accessEn, accessVi],
  ["gatewayAdmin", adminEn, adminVi],
];
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("i18n: từ điển en / vi khớp nhau", () => {
  for (const [name, en, vi] of CATALOGS) {
    it(name, () => {
      assert.deepEqual(Object.keys(vi).sort(), Object.keys(en).sort());
      for (const k of Object.keys(en)) {
        assert.ok(en[k]!.trim() && vi[k]!.trim(), `${name}.${k} trống`);
        assert.deepEqual(vars(vi[k]!), vars(en[k]!), `${name}.${k}: biến khác nhau`);
      }
    });
  }
});
