import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { outboxT, type OutboxT } from "../i18n/server-text.js";
import type { Lang } from "../shared/i18n/lang.js";
import type { OutboxFile } from "../storage/outbox-item-mapping.js";
import { secretFileReason } from "./blocked-secret-files.js";

/**
 * File gửi kèm tin (lệnh MCP `send_file`): đường dẫn tuyệt đối trên máy này, hoặc file đã có trong kho (số đính kèm #N ở
 * read_thread). Kiểm ngay lúc xếp hàng (có thật, là file, có đuôi, không quá cỡ, không phải file bí mật) rồi chụp lại
 * đường dẫn + tên hiển thị + cỡ; daemon đọc file lúc gửi.
 */
export const MAX_FILES = 10;
/** Trần cỡ một file gửi đi: chặn file quá lớn (Baileys đọc file theo luồng từ đường dẫn). WhatsApp còn trần riêng theo loại file */
export const MAX_FILE_BYTES = 500 * 1024 * 1024;
const IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);
const VIDEO_EXT = new Set([".mp4"]);

export const fileKind = (name: string): OutboxFile["kind"] => {
  const ext = path.extname(name).toLowerCase();
  return IMAGE_EXT.has(ext) ? "image" : VIDEO_EXT.has(ext) ? "video" : "file";
};

const inside = (dir: string, p: string) => {
  const rel = path.relative(path.resolve(dir), path.resolve(p));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
};

/** Nơi cất file: thư mục dữ liệu của kho (DB chứa toàn bộ tin, credential, nhật ký thô) là nội bộ, trừ thư mục media */
export type ArchiveFileDirs = { mediaRoot: string; dataDir: string };

/** Một file trên máy -> mục gửi, hoặc lý do không gửi được */
function fromPath(t: OutboxT, filePath: string, name: string, dirs: ArchiveFileDirs): OutboxFile | string {
  // File bí mật chặn TRƯỚC mọi bước khác: lý do luôn là "bị chặn", kể cả đường dẫn sai kiểu (vd đường dẫn Windows trên macOS)
  const secret = secretFileReason(filePath, t.lang);
  if (secret) return t.t("fileBlocked", { name, reason: secret });
  if (!path.isAbsolute(filePath)) return t.t("fileNotAbsolute", { path: filePath });
  if (inside(dirs.dataDir, filePath) && !inside(dirs.mediaRoot, filePath)) return t.t("fileInternalData", { name });
  if (!path.extname(name)) return t.t("fileNoExtension", { name });
  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return t.t("fileNotFound", { path: filePath });
  }
  if (!stat.isFile()) return t.t("fileNotAFile", { path: filePath });
  if (stat.size === 0) return t.t("fileEmpty", { name });
  if (stat.size > MAX_FILE_BYTES) return t.t("fileTooLarge", { name, sizeMb: Math.round(stat.size / 1048576), maxMb: MAX_FILE_BYTES / 1048576 });
  return { path: filePath, name, size: stat.size, kind: fileKind(name) };
}

/** File đã có trong kho theo số đính kèm: tên gốc của file (ảnh không có tên thì đặt theo số đính kèm) */
function fromArchive(t: OutboxT, db: DatabaseSync, dirs: ArchiveFileDirs, id: number): OutboxFile | string {
  const a = db.prepare("SELECT kind, file_name, local_path, status FROM attachments WHERE id = ?").get(id) as
    | { kind: string; file_name: string | null; local_path: string | null; status: string }
    | undefined;
  if (!a) return t.t("attachmentMissing", { id });
  if (a.status === "removed") return t.t("attachmentRemoved", { id });
  if (a.status !== "done" || !a.local_path) return t.t("attachmentNotDownloaded", { id, status: a.status });
  const ext = path.extname(a.local_path);
  const name = a.file_name && path.extname(a.file_name) ? path.basename(a.file_name) : `${a.kind}-${id}${ext}`;
  return fromPath(t, path.resolve(dirs.mediaRoot, a.local_path), name, dirs);
}

/** `lang`: ngôn ngữ câu lỗi (chỉ công cụ MCP `send_file` dùng: truyền tiếng Anh) */
export function resolveOutboxFiles(
  db: DatabaseSync,
  dirs: ArchiveFileDirs,
  req: { paths?: string[]; attachmentIds?: number[] },
  lang: Lang,
): { files: OutboxFile[] } | { error: string } {
  const t = outboxT(lang);
  const paths = req.paths ?? [];
  const ids = req.attachmentIds ?? [];
  if (paths.length + ids.length === 0) return { error: t.t("filesNone") };
  if (paths.length + ids.length > MAX_FILES) return { error: t.t("filesTooMany", { max: MAX_FILES }) };
  const out: OutboxFile[] = [];
  for (const r of [...paths.map((p) => fromPath(t, p, path.basename(p), dirs)), ...ids.map((id) => fromArchive(t, db, dirs, id))]) {
    if (typeof r === "string") return { error: t.t("fileRejected", { reason: r }) };
    out.push(r);
  }
  return { files: out };
}
