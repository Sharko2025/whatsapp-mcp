import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createTranslator, defineCatalog, detectLang, formatBytes, formatDate, interpolate, interpolateParts, langCookie, langFromRequest } from "./index.js";

describe("i18n: chọn ngôn ngữ", () => {
  it("detectLang: đã lưu → trình duyệt vi* → tiếng Anh", () => {
    assert.equal(detectLang("vi", ["en-US"]), "vi", "lựa chọn đã lưu thắng trình duyệt");
    assert.equal(detectLang("en", ["vi-VN", "vi"]), "en");
    assert.equal(detectLang(null, ["en-US", "vi-VN"]), "vi", "bất kỳ mục nào bắt đầu bằng vi");
    assert.equal(detectLang(null, ["VI"]), "vi");
    assert.equal(detectLang(undefined, ["fr-FR", "en"]), "en");
    assert.equal(detectLang(null, []), "en");
    assert.equal(detectLang("de", ["de-DE"]), "en", "giá trị lưu lạ thì bỏ qua");
  });

  it("langFromRequest: cookie lang → Accept-Language vi* → tiếng Anh", () => {
    assert.equal(langFromRequest("zgw_session=abc; lang=vi", "en-US"), "vi");
    assert.equal(langFromRequest("lang=en", "vi-VN,vi;q=0.9"), "en", "cookie thắng Accept-Language");
    assert.equal(langFromRequest(null, "vi-VN,vi;q=0.9,en;q=0.8"), "vi");
    assert.equal(langFromRequest("", "en-US,en;q=0.9,vi;q=0.8"), "en", "chỉ xét ngôn ngữ được ưu tiên nhất");
    assert.equal(langFromRequest(undefined, "en;q=0.5, vi;q=0.9"), "vi", "theo q, không theo thứ tự viết");
    assert.equal(langFromRequest("lang=fr", "vi;q=0"), "en", "cookie lạ bỏ qua; q=0 là không nhận");
    assert.equal(langFromRequest(undefined, undefined), "en");
    assert.equal(langFromRequest("langx=vi; xlang=vi", null), "en", "đúng tên cookie");
  });

  it("cookie chép lựa chọn sang server", () => {
    assert.equal(langCookie("vi"), "lang=vi; Path=/; SameSite=Lax; Max-Age=31536000");
  });
});

describe("i18n: dịch + định dạng", () => {
  const en = { hi: "Hello {name}", plain: "Plain", users_one: "{count} user", users_other: "{count} users" } as const;
  const vi = { hi: "Chào {name}", plain: "Thường", users_one: "{count} người dùng", users_other: "{count} người dùng" } satisfies Record<keyof typeof en, string>;
  const catalog = defineCatalog(en, vi);

  it("interpolate: chèn biến, thiếu biến thì giữ chỗ", () => {
    assert.equal(interpolate("Hello {name}", { name: "An" }), "Hello An");
    assert.equal(interpolate("{a} and {b}", { a: 1 }), "1 and {b}");
    assert.equal(interpolate("No vars"), "No vars");
    assert.deepEqual(interpolateParts("The account {email} is {x}.", { email: { bold: "a@b" }, x: "ok" }), ["The account ", { bold: "a@b" }, " is ", "ok", "."]);
  });

  it("t / td / tp theo ngôn ngữ", () => {
    const e = createTranslator(catalog, "en");
    const v = createTranslator(catalog, "vi");
    assert.equal(e.t("hi", { name: "An" }), "Hello An");
    assert.equal(v.t("hi", { name: "An" }), "Chào An");
    assert.equal(v.t("plain"), "Thường");
    assert.equal(e.td("plain"), "Plain");
    assert.equal(e.tp("users", 1), "1 user");
    assert.equal(e.tp("users", 1200), "1,200 users");
    assert.equal(v.tp("users", 1200), "1.200 người dùng");
  });

  it("ngày, dung lượng theo en-GB / vi-VN", () => {
    assert.equal(formatDate("en", "2026-12-21T08:30:00Z"), "21/12/2026");
    assert.equal(formatDate("vi", "2026-12-21T08:30:00Z"), "21/12/2026");
    assert.equal(formatDate("en", "not a date"), "not a date");
    assert.equal(formatBytes("en", 1.25e9), "1.3 GB");
    assert.equal(formatBytes("vi", 1.25e9), "1,3 GB");
    assert.equal(formatBytes("en", 512e6), "512 MB");
  });
});
