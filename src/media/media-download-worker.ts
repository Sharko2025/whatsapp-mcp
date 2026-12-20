import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { Logger } from "pino";
import { claimNextAttachment, markAttachmentDone, markAttachmentFailed, type PendingAttachment } from "../storage/attachment-queue-store.js";
import { chooseExtension, mediaRelativePath } from "./media-file-naming.js";
import { placeDownloadedFile, saveStreamToTempFile } from "./stream-to-temp-file.js";

/**
 * Lấy nội dung một file đính kèm từ WhatsApp (tải + giải mã bằng mediaKey trong tin gốc). Daemon nối với Baileys
 * (`downloadMediaMessage`, tự xin máy chủ tải lại khi link hết hạn); test thay bản giả.
 * `expired`: máy chủ WhatsApp không còn giữ file (hết hạn, người gửi đã xóa) - không thử lại.
 */
type FetchedMedia =
  | { ok: true; stream: AsyncIterable<Uint8Array>; mime: string | null }
  | { ok: false; permanent: boolean; expired?: boolean; error: string };
export type FetchMedia = (item: PendingAttachment & { rawJson: string }) => Promise<FetchedMedia>;

export type MediaWorkerOptions = {
  db: DatabaseSync;
  mediaDir: string;
  log: Logger;
  fetchMedia: FetchMedia;
  maxBytes: number;
  maxAttempts: number;
  /** Không tải khi chưa nối được WhatsApp (để hàng đợi chờ, không đốt lượt thử) */
  isConnected?: () => boolean;
  now?: () => Date;
  /** Chờ tối đa chừng này để có luồng tải (gồm lượt xin điện thoại tải lại file hết hạn - Baileys chờ không giới hạn) */
  fetchTimeoutMs?: number;
};

const FETCH_TIMEOUT_MS = 120_000;

/** Hết giờ thì trả lỗi tạm (thử lại sau) thay vì treo cả hàng đợi: lời hứa cũ cứ để đó, Baileys tự dọn khi mất kết nối */
function withTimeout<T>(p: Promise<T>, ms: number, onTimeout: () => T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const t = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(onTimeout()), ms);
  });
  return Promise.race([p, t]).finally(() => clearTimeout(timer));
}

const IDLE_MS = 5_000;
const DISCONNECTED_MS = 10_000;
const RETRY_BASE_MS = 60_000;

/**
 * Tải NGAY mọi file đính kèm mới, TỪNG file một. File trên máy chủ WhatsApp hết hạn sau một thời gian (kho không có
 * bước "xin lại link" riêng) nên tải sớm là việc chính; đợt lịch sử điện thoại gửi lúc liên kết thường mang file cũ đã
 * hết hạn - những file đó đóng ở trạng thái `expired`, không thử lại mãi.
 */
export class MediaDownloadWorker {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;

  constructor(private readonly o: MediaWorkerOptions) {}

  /** Tải một file. Trả số ms nên chờ trước lượt sau. */
  async tick(): Promise<number> {
    if (this.o.isConnected && !this.o.isConnected()) return DISCONNECTED_MS;
    const now = (this.o.now ?? (() => new Date()))();
    const item = claimNextAttachment(this.o.db, now.toISOString());
    if (!item) return IDLE_MS;
    try {
      return await this.download(item, now);
    } catch (err) {
      // Lỗi bất ngờ (vd đổi tên file bị khóa) không được để dòng kẹt ở downloading
      const message = err instanceof Error ? err.message : String(err);
      this.retryOrFail(item, now, { error: `Lỗi nội bộ: ${message}`, permanent: false, status: "failed" });
      this.o.log.error({ id: item.id, err }, "Lỗi khi lưu media");
      return 1_000;
    }
  }

  private retryOrFail(item: PendingAttachment, now: Date, r: { error: string; permanent: boolean; status: "failed" | "too_large" | "expired" }): void {
    if (r.permanent || item.attempts >= this.o.maxAttempts) {
      markAttachmentFailed(this.o.db, item.id, { error: r.error, finalStatus: r.status });
    } else {
      const retryAt = new Date(now.getTime() + RETRY_BASE_MS * 2 ** (item.attempts - 1)).toISOString();
      markAttachmentFailed(this.o.db, item.id, { error: r.error, retryAt });
    }
  }

  private async download(item: PendingAttachment, now: Date): Promise<number> {
    const raw = this.o.db.prepare("SELECT raw_json FROM messages WHERE msg_id = ?").get(item.msgId) as { raw_json: string } | undefined;
    if (!raw) {
      markAttachmentFailed(this.o.db, item.id, { error: "Không còn tin gốc trong kho", finalStatus: "failed" });
      return 0;
    }
    const ms = this.o.fetchTimeoutMs ?? FETCH_TIMEOUT_MS;
    const fetched = await withTimeout<FetchedMedia>(this.o.fetchMedia({ ...item, rawJson: raw.raw_json }), ms, () => ({
      ok: false,
      permanent: false,
      error: `Hết ${Math.round(ms / 1000)} giây chờ WhatsApp (điện thoại không gửi lại file) - sẽ thử lại`,
    }));
    if (!fetched.ok) {
      this.retryOrFail(item, now, { error: fetched.error, permanent: fetched.permanent || fetched.expired === true, status: fetched.expired ? "expired" : "failed" });
      this.o.log.warn({ id: item.id, kind: item.kind, error: fetched.error, attempts: item.attempts }, fetched.expired ? "File đã hết hạn trên máy chủ WhatsApp" : "Tải media hỏng");
      return 1_000;
    }
    const saved = await saveStreamToTempFile(fetched.stream, path.join(this.o.mediaDir, ".tmp"), this.o.maxBytes);
    if (!saved.ok) {
      this.retryOrFail(item, now, saved);
      this.o.log.warn({ id: item.id, kind: item.kind, error: saved.error }, "Lưu media hỏng");
      return 1_000;
    }
    const rel = mediaRelativePath(saved.sha256, chooseExtension({ kind: item.kind, fileName: item.fileName, mime: fetched.mime, url: "" }));
    placeDownloadedFile(saved.tempFile, path.join(this.o.mediaDir, rel));
    markAttachmentDone(this.o.db, item.id, { localPath: rel, sha256: saved.sha256, sizeBytes: saved.sizeBytes, mime: fetched.mime });
    this.o.log.debug({ id: item.id, bytes: saved.sizeBytes, rel }, "Đã tải media");
    return 0;
  }

  /** Xóa file tạm còn sót từ lần chạy trước (tiến trình chết giữa lúc tải) */
  sweepTempFiles(): number {
    const dir = path.join(this.o.mediaDir, ".tmp");
    if (!fs.existsSync(dir)) return 0;
    const parts = fs.readdirSync(dir).filter((f) => f.endsWith(".part"));
    for (const f of parts) fs.rmSync(path.join(dir, f), { force: true });
    return parts.length;
  }

  start(): void {
    const loop = async () => {
      if (this.stopped) return;
      let delay = IDLE_MS;
      try {
        delay = await this.tick();
      } catch (err) {
        this.o.log.error({ err }, "Vòng tải media gặp lỗi");
      }
      if (!this.stopped) this.timer = setTimeout(loop, delay);
    };
    this.timer = setTimeout(loop, 1_000);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }
}
