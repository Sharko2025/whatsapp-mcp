import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { ingestArchiveEvent } from "../archive/archive-event-ingestor.js";
import { createSilentLogger } from "../shared/logger.js";
import { openArchiveDatabase } from "../storage/open-archive-database.js";
import { setMeta } from "../storage/thread-directory-store.js";
import { rawKind, type RecordedFixture } from "./recorded-fixture.js";

/**
 * Tầng L1 trên sự kiện THẬT (ghi ở P1 bằng `pnpm live:record-fixtures`, đã ẩn danh): mọi sự kiện vào kho không lỗi,
 * không còn loại tin lạ (unknown:*), giờ tin hợp lệ. Chưa có fixture nào (trước P1) thì không có gì để chạy.
 */
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures");
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json")) : [];

describe("fixture sự kiện WhatsApp thật (L1)", () => {
  if (!files.length) it("chưa có fixture (ghi ở P1)", { skip: true }, () => {});
  for (const file of files) {
    it(file, () => {
      const f = JSON.parse(fs.readFileSync(path.join(dir, file), "utf-8")) as RecordedFixture;
      const db = openArchiveDatabase(":memory:");
      setMeta(db, "self_uid", f.selfJid);
      if (f.selfLid) setMeta(db, "self_lid", f.selfLid);
      const ctx = { selfJid: f.selfJid, selfLid: f.selfLid, resolve: (j: string) => j };
      const unknown: string[] = [];
      for (const e of f.events) {
        if (e.kind === "messages") for (const m of e.messages) if (rawKind(m, ctx).startsWith("unknown:")) unknown.push(rawKind(m, ctx));
        assert.doesNotThrow(() => ingestArchiveEvent(db, e, new Date("2026-01-02T00:00:00Z"), createSilentLogger()));
      }
      assert.deepEqual(unknown, [], "loại tin chưa hiểu - thêm vào normalize-whatsapp-message.ts");
      const bad = db.prepare("SELECT COUNT(*) AS n FROM messages WHERE sent_at IS NULL OR sent_at < '2000'").get() as { n: number };
      assert.equal(bad.n, 0);
    });
  }
});
