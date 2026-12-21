import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { containsUnsafeControlChars } from "../shared/terminal-safe-text.js";
import type { OutboxFile } from "../storage/outbox-item-mapping.js";
import { MAX_FILE_BYTES, MAX_FILES } from "./resolve-outbox-files.js";
import { outboxT } from "../i18n/server-text.js";
import type { en as outboxEn } from "../i18n/outbox.en.js";
import type { Lang } from "../shared/i18n/lang.js";

/**
 * File người dùng chọn / dán trên dashboard để gửi qua WhatsApp. Trình duyệt tải TỪNG file lên (thân yêu cầu là dữ liệu thô),
 * máy chủ ghi thẳng xuống ổ trong thư mục chép file chờ gửi của số (`outbox-files/<mã>/`), không giữ cả file trong bộ nhớ.
 * Sau đó yêu cầu gửi chỉ mang mã tải lên; đổi mã -> mục gửi ở đây. Thư mục không còn mục chờ gửi nào dùng thì vòng dọn
 * `sweepStagedFiles` xóa (thư mục mới tải chưa kịp gửi được giữ một thời gian, xem đó).
 */
export type UploadedFile = { uploadId: string; name: string; size: number };
/** `photo` = gửi vào chùm ảnh (nút Gửi hình ảnh); `file` = thẻ file, kể cả ảnh / video (nút Đính kèm File) */
export type UploadUse = { id: string; as: "photo" | "file" };

const UPLOAD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PHOTO_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);
const META_FILE = "meta.json";
const MAX_NAME_LENGTH = 200;

/** Lỗi tải lên có khóa + biến (namespace outbox): route dịch theo ngôn ngữ người dùng; `message` là bản BACKEND_TEXT_LANG */
export class UploadRejected extends Error {
  constructor(
    readonly key: keyof typeof outboxEn,
    readonly vars: Record<string, string | number> = {},
    readonly status: 400 | 413 = 400,
  ) {
    super(outboxT().td(key, vars));
  }

  /** Câu lỗi theo ngôn ngữ người dùng */
  localized(lang: Lang): string {
    return outboxT(lang).td(this.key, this.vars);
  }
}

/** Tên file gửi đi: chỉ phần tên file, bỏ khoảng trắng hai đầu; phải có đuôi vì kho đoán loại file (ảnh / video / tài liệu) theo đuôi */
export function cleanUploadName(raw: string | undefined): string {
  const name = path.basename(String(raw ?? "").replace(/\\/g, "/")).trim();
  if (!name || name === "." || name === "..") throw new UploadRejected("uploadNameMissing");
  if (name.length > MAX_NAME_LENGTH) throw new UploadRejected("uploadNameTooLong", { max: MAX_NAME_LENGTH });
  if (containsUnsafeControlChars(name)) throw new UploadRejected("uploadNameControlChars");
  if (!path.extname(name) || path.extname(name) === name) throw new UploadRejected("uploadNoExtension", { name });
  return name;
}

/** Ghi một file tải lên; quá trần cỡ hay rỗng thì xóa phần đã ghi và báo lỗi */
export async function saveUpload(
  stagingDir: string,
  rawName: string | undefined,
  body: WebReadableStream<Uint8Array> | ReadableStream<Uint8Array> | null,
  declaredBytes: number | null,
  maxBytes: number = MAX_FILE_BYTES,
): Promise<UploadedFile> {
  const name = cleanUploadName(rawName);
  const tooBig = () => new UploadRejected("uploadTooBig", { name, maxMb: Math.round(maxBytes / 1048576) }, 413);
  if (declaredBytes !== null && declaredBytes > maxBytes) throw tooBig();
  if (!body) throw new UploadRejected("uploadEmpty", { name });

  const uploadId = randomUUID();
  const dir = path.join(stagingDir, uploadId);
  fs.mkdirSync(dir, { recursive: true });
  let size = 0;
  try {
    const counter = new Transform({
      transform(chunk: Buffer, _enc, done) {
        size += chunk.length;
        done(size > maxBytes ? tooBig() : null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(body as WebReadableStream<Uint8Array>), counter, fs.createWriteStream(path.join(dir, fileOf(name))));
    if (size === 0) throw new UploadRejected("uploadEmpty", { name });
    fs.writeFileSync(path.join(dir, META_FILE), JSON.stringify({ name, size }));
    return { uploadId, name, size };
  } catch (err) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw err;
  }
}

/** Tên file trên ổ: cố định theo đuôi (tên gốc chỉ nằm trong meta, không thành đường dẫn) */
const fileOf = (name: string) => `upload${path.extname(name).toLowerCase()}`;

/** Mã tải lên -> mục gửi; mã lạ / đã bị dọn / ảnh không phải ảnh thì báo lỗi, không mục nào được tạo */
export function resolveUploads(stagingDir: string, uses: UploadUse[]): OutboxFile[] {
  if (uses.length > MAX_FILES) throw new UploadRejected("uploadTooManyFiles", { max: MAX_FILES });
  if (new Set(uses.map((u) => u.id)).size !== uses.length) throw new UploadRejected("uploadDuplicate");
  return uses.map((u) => {
    if (!UPLOAD_ID.test(u.id) || (u.as !== "photo" && u.as !== "file")) throw new UploadRejected("uploadBadId");
    const dir = path.join(stagingDir, u.id);
    let meta: { name?: unknown; size?: unknown };
    try {
      meta = JSON.parse(fs.readFileSync(path.join(dir, META_FILE), "utf8")) as typeof meta;
    } catch {
      throw new UploadRejected("uploadExpired");
    }
    const name = cleanUploadName(String(meta.name ?? ""));
    const filePath = path.join(dir, fileOf(name));
    const size = fs.existsSync(filePath) ? fs.statSync(filePath).size : 0;
    if (size === 0) throw new UploadRejected("uploadFileMissing", { name });
    if (u.as === "photo" && !PHOTO_EXT.has(path.extname(name).toLowerCase())) {
      throw new UploadRejected("uploadNotPhoto", { name });
    }
    return { path: filePath, name, size, kind: u.as === "photo" ? "image" : "file" };
  });
}
