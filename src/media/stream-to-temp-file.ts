import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

export type SaveOutcome =
  | { ok: true; tempFile: string; sha256: string; sizeBytes: number }
  | { ok: false; permanent: boolean; status: "failed" | "too_large"; error: string };

class TooLargeError extends Error {}

/**
 * Ghi một luồng byte (media WhatsApp đã giải mã) ra file tạm, vừa ghi vừa băm sha256 và đếm byte. Vượt trần thì dừng
 * ngay (không tải hết file khổng lồ rồi mới bỏ). Mọi lỗi (mạng, đĩa đầy) gom vào kết quả - không lỗi nào rơi ra thành
 * uncaughtException làm chết cả daemon. File tạm chỉ chủ tài khoản đọc được (0600).
 */
export async function saveStreamToTempFile(
  source: AsyncIterable<Uint8Array> | Readable,
  tempDir: string,
  maxBytes: number,
  /** Luồng không có byte nào trong chừng này thì bỏ (mạng treo không được giữ hàng đợi mãi) */
  idleMs = 60_000,
): Promise<SaveOutcome> {
  fs.mkdirSync(tempDir, { recursive: true });
  const idle = new AbortController();
  let idleTimer: ReturnType<typeof setTimeout> = setTimeout(() => idle.abort(), idleMs);
  const touch = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => idle.abort(), idleMs);
  };
  const tempFile = path.join(tempDir, `${crypto.randomUUID()}.part`);
  const hash = crypto.createHash("sha256");
  let size = 0;
  const meter = new Transform({
    transform(chunk: Buffer, _enc, done) {
      touch();
      size += chunk.byteLength;
      if (size > maxBytes) return done(new TooLargeError());
      hash.update(chunk);
      done(null, chunk);
    },
  });
  try {
    // Hết giờ: bỏ luôn, không chờ nguồn chịu đóng (nguồn đang treo có thể không bao giờ đóng)
    const gaveUp = new Promise<never>((_, reject) => idle.signal.addEventListener("abort", () => reject(new Error("idle")), { once: true }));
    const piped = pipeline(source instanceof Readable ? source : Readable.from(source), meter, fs.createWriteStream(tempFile, { mode: 0o600 }), { signal: idle.signal });
    piped.catch(() => undefined);
    await Promise.race([piped, gaveUp]);
  } catch (err) {
    fs.rmSync(tempFile, { force: true });
    if (idle.signal.aborted) return { ok: false, permanent: false, status: "failed", error: `Đứt khi tải: ${Math.round(idleMs / 1000)} giây không nhận được byte nào` };
    if (err instanceof TooLargeError) return { ok: false, permanent: true, status: "too_large", error: `File vượt trần ${maxBytes} byte` };
    return { ok: false, permanent: false, status: "failed", error: `Đứt khi tải: ${err instanceof Error ? err.message : String(err)}` };
  } finally {
    clearTimeout(idleTimer);
  }
  if (size === 0) {
    fs.rmSync(tempFile, { force: true });
    return { ok: false, permanent: false, status: "failed", error: "Tải về 0 byte - sẽ thử lại" };
  }
  return { ok: true, tempFile, sha256: hash.digest("hex"), sizeBytes: size };
}

/** Đưa file tạm vào chỗ cuối; file cùng nội dung đã có (cùng sha256) thì bỏ bản tạm */
export function placeDownloadedFile(tempFile: string, finalPath: string): void {
  try {
    fs.mkdirSync(path.dirname(finalPath), { recursive: true });
    if (fs.existsSync(finalPath)) fs.rmSync(tempFile, { force: true });
    else fs.renameSync(tempFile, finalPath);
  } catch (err) {
    fs.rmSync(tempFile, { force: true });
    throw err;
  }
}
