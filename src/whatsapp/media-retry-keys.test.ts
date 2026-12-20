import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import { getMediaKeys } from "baileys";
import { chooseMediaKey, macMatches } from "./media-retry-keys.js";

/** Mã hóa như WhatsApp: AES-256-CBC + 10 byte HMAC */
async function encryptLikeWhatsApp(plain: Buffer, mediaKey: Buffer) {
  const k = await getMediaKeys(mediaKey, "image");
  const c = crypto.createCipheriv("aes-256-cbc", k.cipherKey, k.iv);
  const enc = Buffer.concat([c.update(plain), c.final()]);
  const mac = crypto.createHmac("sha256", k.macKey!).update(k.iv).update(enc).digest().subarray(0, 10);
  return Buffer.concat([enc, mac]);
}

describe("chọn khóa giải mã cho file điện thoại gửi lại", () => {
  const original = crypto.randomBytes(32);
  const secret = crypto.randomBytes(32);
  const derive = (key: Buffer) => getMediaKeys(key, "image");

  it("file mã hóa bằng khóa gốc: chọn khóa gốc", async () => {
    const file = await encryptLikeWhatsApp(Buffer.from("ảnh cũ"), original);
    assert.equal(macMatches(file, await derive(original)), true);
    assert.equal((await chooseMediaKey(file, [{ name: "original", mediaKey: original }, { name: "messageSecret", mediaKey: secret }], derive))?.name, "original");
  });

  it("file mã hóa bằng messageSecret (khóa gốc báo MAC mismatch): chọn messageSecret", async () => {
    const file = await encryptLikeWhatsApp(Buffer.from("ảnh cũ gửi lại"), secret);
    assert.equal(macMatches(file, await derive(original)), false);
    assert.equal((await chooseMediaKey(file, [{ name: "original", mediaKey: original }, { name: "messageSecret", mediaKey: secret }], derive))?.name, "messageSecret");
  });

  it("không khóa nào khớp, hay file cụt: null", async () => {
    const file = await encryptLikeWhatsApp(Buffer.from("x"), crypto.randomBytes(32));
    assert.equal(await chooseMediaKey(file, [{ name: "original", mediaKey: original }], derive), null);
    assert.equal(macMatches(Buffer.alloc(5), await derive(original)), false);
  });
});
