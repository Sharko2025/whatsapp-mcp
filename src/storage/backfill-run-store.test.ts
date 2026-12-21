import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { backfillForGap, recordBackfillRun, recordNewSessionBackfill, type BackfillRun } from "./backfill-run-store.js";
import { openArchiveDatabase } from "./open-archive-database.js";

// Khoảng không nghe kết thúc (nối lại) lúc 16:00 giờ VN
const GAP_END = "2026-03-10T09:00:00.000Z";
const at = (minutesAfterGapEnd: number) => new Date(Date.parse(GAP_END) + minutesAfterGapEnd * 60_000).toISOString();
const run = (o: Partial<BackfillRun>): BackfillRun => ({
  queue: "history_sync",
  startedAt: at(0),
  finishedAt: at(0.2),
  pages: 1,
  items: 0,
  outcome: "complete",
  detail: null,
  ...o,
});

let db = openArchiveDatabase(":memory:");
beforeEach(() => {
  db = openArchiveDatabase(":memory:");
});

describe("backfillForGap (đợt lịch sử WhatsApp gửi khi nối lại)", () => {
  it("đợt lịch sử xong ngay sau khoảng: đã lấy bù đủ, kèm số tin", () => {
    recordBackfillRun(db, run({ items: 11 }));
    assert.deepEqual(backfillForGap(db, GAP_END), { status: "filled", items: 11, detail: null });
  });

  it("đợt lịch sử dừng dở: có thể thiếu, kèm lý do", () => {
    recordBackfillRun(db, run({ outcome: "incomplete", detail: "Mất kết nối giữa đợt lịch sử" }));
    assert.deepEqual(backfillForGap(db, GAP_END), { status: "incomplete", items: 0, detail: "Mất kết nối giữa đợt lịch sử" });
  });

  it("dừng dở rồi lần nối lại sau (trong cửa sổ) xong: đã lấy bù đủ", () => {
    recordBackfillRun(db, run({ outcome: "incomplete", detail: "Mất kết nối giữa đợt lịch sử" }));
    recordBackfillRun(db, run({ startedAt: at(3), items: 2 }));
    assert.equal(backfillForGap(db, GAP_END).status, "filled");
  });

  it("vừa liên kết lại thiết bị (phiên mới): có thể thiếu dù đợt lịch sử xong", () => {
    recordNewSessionBackfill(db, at(-0.1));
    recordBackfillRun(db, run({}));
    const r = backfillForGap(db, GAP_END);
    assert.equal(r.status, "incomplete");
    assert.match(r.detail ?? "", /just linked again/);
  });

  it("không có đợt lịch sử nào quanh lúc nối lại: chưa rõ", () => {
    recordBackfillRun(db, run({ startedAt: at(120) }));
    assert.equal(backfillForGap(db, GAP_END).status, "unknown");
  });
});
