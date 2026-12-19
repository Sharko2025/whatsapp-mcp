import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sampleMessage } from "./archive-store-test-helpers.js";
import { liveSpikeReport } from "./live-spike-report.js";
import { upsertMessage } from "./message-write-store.js";
import { openArchiveDatabase } from "./open-archive-database.js";

describe("báo cáo chạy thử P1", () => {
  it("đếm theo nguồn và loại, không in nội dung tin", () => {
    const db = openArchiveDatabase(":memory:");
    upsertMessage(db, sampleMessage({ msgId: "1", text: "nội dung bí mật" }), { source: "history_sync", receivedAt: "2026-12-20T01:00:00.000Z" });
    upsertMessage(db, sampleMessage({ msgId: "2", msgType: "image", text: "" }), { source: "live", receivedAt: "2026-12-20T02:00:00.000Z" });
    const r = liveSpikeReport(db);
    assert.match(r, /\| history_sync \| 1 \|/);
    assert.match(r, /\| image \| 1 \|/);
    assert.ok(!r.includes("bí mật"));
  });
});
