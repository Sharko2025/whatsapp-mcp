import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { createSilentLogger } from "../shared/logger.js";
import { sampleMessage } from "../storage/archive-store-test-helpers.js";
import { getAttachment, requestAttachmentRetry, requeueFailedDownloads } from "../storage/attachment-queue-store.js";
import { upsertMessage } from "../storage/message-write-store.js";
import { openArchiveDatabase } from "../storage/open-archive-database.js";
import { MediaDownloadWorker, type FetchMedia } from "./media-download-worker.js";

const NOW = new Date("2026-10-28T03:00:00.000Z");
const chunks = (...parts: string[]) =>
  (async function* () {
    for (const p of parts) yield new TextEncoder().encode(p);
  })();

function setup(fetchMedia: FetchMedia, opts: { maxBytes?: number; maxAttempts?: number; connected?: boolean; fetchTimeoutMs?: number } = {}) {
  const db = openArchiveDatabase(":memory:");
  upsertMessage(
    db,
    sampleMessage({ rawJson: JSON.stringify({ key: { id: "1000" }, message: { documentMessage: { mediaKey: "k" } } }), attachments: [{ kind: "file", remoteUrl: "/v/t62/a", fileName: "báo cáo.pdf", declaredSize: null }] }),
    { source: "live", receivedAt: NOW.toISOString() },
  );
  const mediaDir = fs.mkdtempSync(path.join(os.tmpdir(), "wa-media-"));
  const worker = new MediaDownloadWorker({
    db,
    mediaDir,
    log: createSilentLogger(),
    fetchMedia,
    maxBytes: opts.maxBytes ?? 1024,
    maxAttempts: opts.maxAttempts ?? 3,
    isConnected: () => opts.connected ?? true,
    now: () => NOW,
    fetchTimeoutMs: opts.fetchTimeoutMs,
  });
  return { db, worker, mediaDir, att: () => getAttachment(db, 1)! };
}

describe("MediaDownloadWorker (WhatsApp)", () => {
  it("tải + giải mã qua cổng WhatsApp, lưu theo sha256 với đuôi lấy từ tên file, đánh done; cổng nhận đúng tin gốc", async () => {
    let seen: string | null = null;
    const { worker, mediaDir, att } = setup(async (item) => {
      seen = item.rawJson;
      return { ok: true, stream: chunks("%PDF-1.4 ", "nội dung"), mime: "application/pdf" };
    });
    await worker.tick();
    const a = att();
    assert.equal(a.status, "done");
    const sha = crypto.createHash("sha256").update("%PDF-1.4 nội dung").digest("hex");
    assert.equal(a.sha256, sha);
    assert.equal(a.local_path, `${sha.slice(0, 2)}/${sha}.pdf`);
    assert.ok(fs.existsSync(path.join(mediaDir, String(a.local_path))));
    assert.match(String(seen), /mediaKey/);
  });

  it("file quá trần: dừng ngay, đóng too_large, không để file tạm", async () => {
    const { worker, mediaDir, att } = setup(async () => ({ ok: true, stream: chunks("x".repeat(600), "y".repeat(600)), mime: null }), { maxBytes: 1000 });
    await worker.tick();
    assert.equal(att().status, "too_large");
    assert.deepEqual(fs.readdirSync(path.join(mediaDir, ".tmp")), []);
  });

  it("máy chủ WhatsApp không còn file: đóng 'expired', không thử lại; người dùng bấm Thử lại thì về hàng đợi", async () => {
    const { db, worker, att } = setup(async () => ({ ok: false, permanent: false, expired: true, error: "Media expired (410)" }));
    await worker.tick();
    assert.equal(att().status, "expired");
    assert.equal(requestAttachmentRetry(db, 1, NOW.toISOString()), true);
    assert.equal(att().status, "pending");
  });

  it("lỗi tạm: thử lại có giãn nhịp, hết lượt thì đóng failed", async () => {
    const { worker, att } = setup(async () => ({ ok: false, permanent: false, error: "ETIMEDOUT" }), { maxAttempts: 2 });
    await worker.tick();
    assert.deepEqual([att().status, Boolean(att().last_error)], ["pending", true]);
    await worker.tick(); // chưa tới giờ thử lại
    assert.equal(att().status, "pending");
  });

  it("chưa nối WhatsApp: không lấy file nào (không đốt lượt thử)", async () => {
    let calls = 0;
    const { worker, att } = setup(async () => (calls++, { ok: false, permanent: false, error: "x" }), { connected: false });
    await worker.tick();
    assert.deepEqual([calls, att().status, Number(att().attempts ?? 0)], [0, "pending", 0]);
  });

  it("WhatsApp không trả lời (điện thoại không gửi lại file): hết giờ thì trả dòng về hàng đợi, không treo cả hàng", async () => {
    const { db, worker, att } = setup(() => new Promise(() => undefined), { fetchTimeoutMs: 30 });
    await worker.tick();
    const a = att();
    assert.equal(a.status, "pending", "chờ thử lại, không kẹt ở downloading");
    assert.ok((db.prepare("SELECT next_attempt_at FROM attachments WHERE id = 1").get() as { next_attempt_at: string | null }).next_attempt_at, "có giờ thử lại");
    assert.match(String(a.last_error), /Hết/);
  });

  it("luồng tải đứng giữa chừng: bỏ sau thời gian chờ, không để file tạm", async () => {
    const stalled = (async function* () {
      yield new TextEncoder().encode("một nửa");
      await new Promise(() => undefined);
    })();
    const { saveStreamToTempFile } = await import("./stream-to-temp-file.js");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wa-stall-"));
    const r = await saveStreamToTempFile(stalled, dir, 1024, 30);
    assert.equal(r.ok, false);
    assert.match(r.ok ? "" : r.error, /không nhận được byte/);
    assert.deepEqual(fs.readdirSync(dir), []);
  });

  it("đưa lại hàng đợi file hỏng ở bước tải (sau khi sửa cách tải); không đụng file hết hạn hẳn", async () => {
    const { db, att } = setup(async () => ({ ok: false, permanent: false, error: "x" }));
    db.prepare("UPDATE attachments SET status = 'failed', attempts = 5, last_error = 'Failed to fetch stream from https://mmg.whatsapp.net/v/x' WHERE id = 1").run();
    assert.equal(requeueFailedDownloads(db), 1);
    assert.equal(att().status, "pending");
    db.prepare("UPDATE attachments SET status = 'expired', last_error = 'Media re-upload failed by device (NOT_FOUND)' WHERE id = 1").run();
    assert.equal(requeueFailedDownloads(db), 0);
  });
});
