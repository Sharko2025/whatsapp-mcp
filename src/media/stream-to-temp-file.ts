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
export async function saveStreamToTempFile(source: AsyncIterable<Uint8Array> | Readable, tempDir: string, maxBytes: number): Promise<SaveOutcome> {
  fs.mkdirSync(tempDir, { recursive: true });
  const tempFile = path.join(tempDir, `${crypto.randomUUID()}.part`);
  const hash = crypto.createHash("sha256");
  let size = 0;
  const meter = new Transform({
    transform(chunk: Buffer, _enc, done) {
      size += chunk.byteLength;
      if (size > maxBytes) return done(new TooLargeError());
      hash.update(chunk);
      done(null, chunk);
    },
  });
  try {
    await pipeline(source instanceof Readable ? source : Readable.from(source), meter, fs.createWriteStream(tempFile, { mode: 0o600 }));
  } catch (err) {
    fs.rmSync(tempFile, { force: true });
    if (err instanceof TooLargeError) return { ok: false, permanent: true, status: "too_large", error: `File vượt trần ${maxBytes} byte` };
    return { ok: false, permanent: false, status: "failed", error: `Đứt khi tải: ${err instanceof Error ? err.message : String(err)}` };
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
