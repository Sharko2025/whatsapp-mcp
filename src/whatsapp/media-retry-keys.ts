import crypto from "node:crypto";

/**
 * File WhatsApp mã hóa: `ciphertext || mac` (mac = 10 byte đầu của HMAC-SHA256(macKey, iv || ciphertext)); iv, cipherKey,
 * macKey suy ra từ mediaKey (HKDF, theo loại media).
 *
 * Trên số thật, file cũ điện thoại gửi lên lại (media retry) giải mã bằng mediaKey gốc báo "Media MAC mismatch". Thông báo
 * gửi lại của WhatsApp có thêm `messageSecret` mà Baileys bỏ qua. Ở đây thử từng khóa ứng viên (gốc, messageSecret) và
 * chọn khóa có MAC khớp - kiểm MAC là đủ chắc chắn, khóa sai gần như không thể khớp.
 */
export type DerivedMediaKeys = { iv: Uint8Array; macKey?: Uint8Array };
export const MEDIA_MAC_LENGTH = 10;

export function macMatches(encFile: Uint8Array, keys: DerivedMediaKeys): boolean {
  if (!keys.macKey || encFile.length <= MEDIA_MAC_LENGTH) return false;
  const body = encFile.subarray(0, encFile.length - MEDIA_MAC_LENGTH);
  const mac = encFile.subarray(encFile.length - MEDIA_MAC_LENGTH);
  const expected = crypto.createHmac("sha256", keys.macKey).update(keys.iv).update(body).digest().subarray(0, MEDIA_MAC_LENGTH);
  return crypto.timingSafeEqual(expected, mac);
}

export async function chooseMediaKey<K>(
  encFile: Uint8Array,
  candidates: ReadonlyArray<{ name: string; mediaKey: K }>,
  derive: (mediaKey: K) => Promise<DerivedMediaKeys>,
): Promise<{ name: string; mediaKey: K } | null> {
  for (const c of candidates) {
    if (macMatches(encFile, await derive(c.mediaKey))) return c;
  }
  return null;
}

/** sha256 base64 (cùng dạng `fileEncSha256` trong tin) - để biết file gửi lại có phải đúng bản mã hóa gốc không */
export const sha256Base64 = (b: Uint8Array) => crypto.createHash("sha256").update(b).digest("base64");
