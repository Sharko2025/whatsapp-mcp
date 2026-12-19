import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { AttachmentKind, NormalizedMessage } from "../archive/archived-message-types.js";
import { chooseExtension, mediaRelativePath } from "../media/media-file-naming.js";
import { mimeForSending } from "../shared/safe-mime-from-file-name.js";
import { markAttachmentDone } from "../storage/attachment-queue-store.js";
import { upsertMessage } from "../storage/message-write-store.js";
import { getMeta } from "../storage/thread-directory-store.js";
import { zonedLocalToUtcIso, type ExportEntry } from "./parse-whatsapp-export-chat.js";

export type ImportTarget = { threadId: string; threadType: "user" | "group"; threadName: string | null };
export type ImportResult = { imported: number; alreadyInArchive: number; files: number; filesMissing: number; firstAt: string | null; lastAt: string | null };

const KIND_BY_EXT: Array<[RegExp, AttachmentKind, string]> = [
  [/\.(jpe?g|png|heic|heif)$/i, "photo", "image"],
  [/\.webp$/i, "sticker", "sticker"],
  [/\.gif$/i, "gif", "gif"],
  [/\.(mp4|mov|3gp|m4v)$/i, "video", "video"],
  [/\.(opus|ogg)$/i, "voice", "voice"],
  [/\.(m4a|mp3|aac|wav|amr)$/i, "file", "audio"],
];
const kindOf = (fileName: string): { kind: AttachmentKind; msgType: string } => {
  const hit = KIND_BY_EXT.find(([re]) => re.test(fileName));
  return hit ? { kind: hit[1], msgType: hit[2] } : { kind: "file", msgType: "document" };
};
const norm = (s: string) => s.normalize("NFC").trim().toLowerCase();

/**
 * Nhập các dòng của file Xuất đoạn chat vào MỘT hội thoại có sẵn trong kho (nguồn `import`).
 * - Người gửi: đúng tên `meName` = mình; 1-1: người còn lại = người của hội thoại; nhóm: tra tên trong danh bạ của kho
 *   (tên lưu trong danh bạ, rồi tên tự đặt), không thấy thì giữ tên làm người gửi riêng.
 * - Tin đã có trong kho (cùng chiều gửi, cùng chữ, lệch không quá 60 giây - file xuất Android chỉ ghi tới phút) thì bỏ qua,
 *   nên nhập sau khi đã có lịch sử từ điện thoại không sinh tin trùng. Mã tin tính từ nội dung: nhập lại không trùng.
 * - File kèm có trong thư mục xuất thì chép vào kho (theo sha256); không có thì ghi là thiếu.
 */
export function importExportEntries(
  db: DatabaseSync,
  o: { entries: ExportEntry[]; target: ImportTarget; meName: string; timeZone: string; filesDir: string | null; mediaDir: string },
): ImportResult {
  const self = getMeta(db, "self_uid") ?? "me";
  const contacts = db.prepare("SELECT user_id, alias, display_name FROM contacts").all() as Array<{ user_id: string; alias: string | null; display_name: string | null }>;
  const byName = new Map<string, string>();
  for (const c of contacts) for (const n of [c.display_name, c.alias]) if (n) byName.set(norm(n), c.user_id);
  const existing = db.prepare(
    `SELECT 1 FROM messages WHERE thread_id = ? AND is_self = ? AND text = ? AND source <> 'import'
       AND ABS(strftime('%s', sent_at) - strftime('%s', ?)) <= 60 LIMIT 1`,
  );
  const seen = new Map<string, number>();
  const result: ImportResult = { imported: 0, alreadyInArchive: 0, files: 0, filesMissing: 0, firstAt: null, lastAt: null };

  for (const e of o.entries) {
    const sentAt = zonedLocalToUtcIso(e.local, o.timeZone);
    const system = e.sender === null || (o.target.threadType === "group" && o.target.threadName !== null && norm(e.sender) === norm(o.target.threadName));
    const isSelf = !system && norm(e.sender!) === norm(o.meName);
    const senderId = system ? "" : isSelf ? self : o.target.threadType === "user" ? o.target.threadId : (byName.get(norm(e.sender!)) ?? `import:${e.sender}`);
    const file = e.attachment && "fileName" in e.attachment ? e.attachment.fileName : null;
    const kind = file ? kindOf(file) : null;
    const msgType = system ? "system" : kind ? kind.msgType : e.attachment ? "document" : "text";
    const text = e.text || (e.attachment && "omitted" in e.attachment ? "[file không kèm trong bản xuất]" : "");
    if (!system && text && existing.get(o.target.threadId, isSelf ? 1 : 0, text, sentAt)) {
      result.alreadyInArchive++;
      continue;
    }
    const fingerprint = `${o.target.threadId}|${sentAt}|${e.sender ?? ""}|${text}|${file ?? ""}`;
    const n = (seen.get(fingerprint) ?? 0) + 1;
    seen.set(fingerprint, n);
    const msgId = `imp-${crypto.createHash("sha1").update(`${fingerprint}|${n}`).digest("hex").slice(0, 24)}`;
    const msg: NormalizedMessage = {
      msgId,
      cliMsgId: null,
      threadId: o.target.threadId,
      threadType: o.target.threadType,
      senderId,
      senderName: system ? null : e.sender,
      isSelf,
      msgType,
      text,
      quoteMsgId: null,
      sentAt,
      attachments: file && kind ? [{ kind: kind.kind, remoteUrl: `import:${file}`, fileName: file, declaredSize: null }] : [],
      extrasJson: null,
      rawJson: JSON.stringify({ import: "whatsapp-export-chat", sender: e.sender, local: e.local }),
    };
    const { inserted } = upsertMessage(db, msg, { source: "import", receivedAt: new Date().toISOString() });
    if (!inserted) continue;
    result.imported++;
    result.firstAt ??= sentAt;
    result.lastAt = sentAt;
    if (file) {
      const att = db.prepare("SELECT id FROM attachments WHERE msg_id = ?").get(msgId) as { id: number } | undefined;
      const src = o.filesDir ? path.join(o.filesDir, path.basename(file)) : null;
      if (att && src && fs.existsSync(src)) {
        const bytes = fs.readFileSync(src);
        const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
        const mime = mimeForSending(file);
        const rel = mediaRelativePath(sha256, chooseExtension({ kind: kind!.kind, fileName: file, mime, url: "" }));
        const dest = path.join(o.mediaDir, rel);
        if (!fs.existsSync(dest)) {
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.copyFileSync(src, dest);
        }
        markAttachmentDone(db, att.id, { localPath: rel, sha256, sizeBytes: bytes.byteLength, mime });
        result.files++;
      } else if (att) {
        db.prepare("UPDATE attachments SET status = 'failed', last_error = 'Không có trong bản xuất' WHERE id = ?").run(att.id);
        result.filesMissing++;
      }
    }
  }
  return result;
}
