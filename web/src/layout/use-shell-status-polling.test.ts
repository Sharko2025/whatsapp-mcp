import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nextPollDelay, withTimeout } from "./use-shell-status-polling";

describe("vòng hỏi trạng thái phiên của dashboard", () => {
  it("chưa tải được lần nào: hỏi lại sau 2 giây (không đứng ở Đang tải 15 giây)", () => {
    assert.equal(nextPollDelay({ loaded: false, fastState: false, boosting: false }), 2_000);
    assert.equal(nextPollDelay({ loaded: true, fastState: false, boosting: false }), 15_000);
    assert.equal(nextPollDelay({ loaded: true, fastState: true, boosting: false }), 2_000);
  });

  it("một lượt hỏi treo: hết giờ thì báo lỗi để vòng hỏi chạy tiếp", async () => {
    await assert.rejects(withTimeout(new Promise(() => undefined), 20), /timeout/);
    assert.equal(await withTimeout(Promise.resolve(7), 20), 7);
  });
});
