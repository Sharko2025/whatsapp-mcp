import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ListenerGap } from "../storage/connection-event-store.js";
import { describeListenerGaps } from "./archive-sync-status-gaps.js";

const t = (iso: string | null) => (iso ? iso.slice(11, 16) : "?");
const gap = (o: Partial<ListenerGap>): ListenerGap => ({ from: "2026-03-10T07:00:00.000Z", to: "2026-03-10T09:00:00.000Z", closeCode: null, ...o });

describe("describeListenerGaps (sync_status)", () => {
  it("khoảng đã lấy bù đủ nói rõ, không còn câu 'có thể thiếu' chung chung", () => {
    const out = describeListenerGaps([gap({ asleep: true, backfill: "filled", backfillItems: 20, messagesInGap: 30 })], t, 7);
    assert.match(out, /FULLY BACKFILLED/);
    assert.match(out, /the phone resent 20 message/);
    assert.match(out, /the archive has 30 message\(s\) in this period/);
    assert.doesNotMatch(out, /MESSAGES MAY BE MISSING/);
  });

  it("khoảng có thể thiếu nêu lý do và cách lấy lại", () => {
    const out = describeListenerGaps([gap({ backfill: "incomplete", backfillDetail: "Chạm trần trang", messagesInGap: 3 })], t, 7);
    assert.match(out, /MESSAGES MAY BE MISSING: Chạm trần trang/);
    assert.match(out, /sync from the phone/);
  });

  it("lý do đã lưu (câu của kho, bản tiếng Việt cũ hay tiếng Anh) hiện bằng tiếng Anh", () => {
    const vi = "Mất kết nối giữa đợt lịch sử";
    const out = describeListenerGaps([gap({ backfill: "incomplete", backfillDetail: vi, messagesInGap: 0 })], t, 7);
    assert.match(out, /MESSAGES MAY BE MISSING: Connection lost during a history batch;/);
  });

  it("khoảng chưa rõ (kèm cách làm cho chắc) và khoảng chưa nối lại", () => {
    const out = describeListenerGaps([gap({ backfill: "unknown", messagesInGap: 0 }), gap({ to: null })], t, 7);
    assert.match(out, /unknown whether it was fully backfilled/);
    assert.match(out, /sync that day from the phone/);
    assert.match(out, /STILL NOT RECONNECTED/);
  });

  it("khoảng đã đồng bộ từ điện thoại", () => {
    const out = describeListenerGaps([gap({ backfill: "synced", messagesInGap: 7 })], t, 7);
    assert.match(out, /SYNCED FROM THE PHONE \(the archive has 7 message\(s\) in this period\)/);
    assert.match(out, /1 synced from the phone/);
  });

  it("dòng tóm tắt đếm theo kết quả", () => {
    const out = describeListenerGaps(
      [gap({ backfill: "filled", backfillItems: 0, messagesInGap: 0 }), gap({ backfill: "incomplete", messagesInGap: 0 }), gap({ backfill: "unknown", messagesInGap: 0 })],
      t,
      7,
    );
    assert.match(out, /1 fully backfilled, 1 may be missing messages, 1 unknown/);
  });

  it("không có khoảng nào", () => {
    assert.match(describeListenerGaps([], t, 7), /No listening gaps recorded/);
  });
});
