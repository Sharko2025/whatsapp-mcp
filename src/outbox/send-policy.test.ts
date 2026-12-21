import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseEnv } from "../config/env-schema.js";
import { defaultSendSettings } from "../storage/send-settings-store.js";
import { evaluateSendPolicy, randomGapMs, type SendPolicyInput } from "./send-policy.js";

const settings = defaultSendSettings(parseEnv({}));
const batchOn = { ...settings, batchDailyCap: 10 };
const NOW = new Date("2026-10-28T03:00:00.000Z");

const base = (o: Partial<SendPolicyInput> = {}): SendPolicyInput => ({
  now: NOW,
  localHour: 10,
  killed: false,
  killReason: null,
  mode: "single",
  recipient: { threadType: "user", known: true },
  lastAttemptAt: null,
  lastBatchAttemptAt: null,
  batchGapMs: 60_000,
  batchSentToday: 0,
  settings,
  nextBatchWindowOpenAt: "2026-10-29T00:00:00.000Z",
  tomorrowBatchWindowOpenAt: "2026-10-29T00:00:00.000Z",
  ...o,
});

describe("evaluateSendPolicy - tin lẻ", () => {
  it("tới hội thoại đã có: gửi được cả lúc nửa đêm, dù đã gửi nhiều", () => {
    assert.deepEqual(evaluateSendPolicy(base({ localHour: 2, batchSentToday: 9999 })), { action: "send" });
  });

  it("người lạ (không có hội thoại, không trong danh bạ): từ chối - luật WhatsApp", () => {
    const d = evaluateSendPolicy(base({ recipient: { threadType: "user", known: false } }));
    assert.equal(d.action, "reject");
    assert.match(d.action === "reject" ? d.reason : "", /conversations already in the archive/);
  });

  it("chỉ chờ đủ vài giây kể từ tin trước", () => {
    const gap = settings.singleMinGapSeconds * 1000;
    const d = evaluateSendPolicy(base({ lastAttemptAt: new Date(NOW.getTime() - 1_000) }));
    assert.deepEqual(d.action === "wait" && [d.scope, d.retryAt], ["global", new Date(NOW.getTime() - 1_000 + gap).toISOString()]);
    assert.equal(evaluateSendPolicy(base({ lastAttemptAt: new Date(NOW.getTime() - gap) })).action, "send");
  });

  it("kill switch chặn cả tin lẻ, và kiểm lại sau 2 giây để mở khóa là tin đi ngay", () => {
    const d = evaluateSendPolicy(base({ killed: true, killReason: "x" }));
    assert.equal(d.action, "wait");
    assert.equal(d.action === "wait" && Date.parse(d.retryAt) - NOW.getTime(), 2_000);
  });
});

describe("evaluateSendPolicy - lô gửi nhiều người", () => {
  const batch = (o: Partial<SendPolicyInput> = {}) => base({ mode: "batch", settings: batchOn, ...o });

  it("mặc định TẮT (trần ngày 0): từ chối ngay, không treo chờ", () => {
    const d = evaluateSendPolicy(base({ mode: "batch" }));
    assert.equal(d.action, "reject");
    assert.match(d.action === "reject" ? d.reason : "", /Batch sending is off/);
  });

  it("bật: tới hội thoại đã có thì gửi; người lạ vẫn bị từ chối", () => {
    assert.equal(evaluateSendPolicy(batch()).action, "send");
    assert.equal(evaluateSendPolicy(batch({ recipient: { threadType: "user", known: false } })).action, "reject");
  });

  it("lô vào nhóm bị từ chối", () => {
    assert.equal(evaluateSendPolicy(batch({ recipient: { threadType: "group", known: true } })).action, "reject");
  });

  it("ngoài khung giờ / đủ trần ngày / chưa đủ nhịp: chỉ dời riêng tin lô (scope item)", () => {
    for (const o of [
      { localHour: batchOn.batchWindowEndHour },
      { localHour: batchOn.batchWindowStartHour - 1 },
      { batchSentToday: batchOn.batchDailyCap },
      { lastBatchAttemptAt: new Date(NOW.getTime() - 10_000) },
    ]) {
      const d = evaluateSendPolicy(batch(o));
      assert.equal(d.action === "wait" && d.scope, "item", JSON.stringify(o));
    }
    assert.equal(evaluateSendPolicy(batch({ lastBatchAttemptAt: new Date(NOW.getTime() - 61_000) })).action, "send");
  });

  it("randomGapMs nằm trong [min, max]", () => {
    assert.equal(randomGapMs(45, 180, () => 0), 45_000);
    assert.equal(randomGapMs(45, 180, () => 1), 180_000);
  });
});
