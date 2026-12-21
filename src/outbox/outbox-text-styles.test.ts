import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseEnv } from "../config/env-schema.js";
import { createSilentLogger } from "../shared/logger.js";
import { openArchiveDatabase } from "../storage/open-archive-database.js";
import { enqueueOutboxItem, type OutboxTextStyle } from "../storage/outbox-store.js";
import { OutboxSender } from "./outbox-sender-loop.js";
import { checkOutboxStyles } from "./outbox-text-styles.js";
import { stylesToWhatsAppMarkup } from "../whatsapp/outbox-whatsapp-content.js";

describe("định dạng chữ của tin gửi đi", () => {
  it("không có định dạng thì danh sách rỗng", () => {
    assert.deepEqual(checkOutboxStyles(undefined, "Chào"), { styles: [] });
  });

  it("nhận đúng bộ mã của thanh định dạng, kể cả gộp nhiều mã một đoạn", () => {
    const text = "Hẹn họp lúc 9h nhé\nMục hai";
    const styles = [
      { start: 0, len: 7, st: "b" },
      { start: 8, len: 3, st: "i,s" },
      { start: 19, len: 7, st: "lst_2" },
      { start: 19, len: 7, st: "ind_20" },
    ];
    assert.deepEqual(checkOutboxStyles(styles, text), { styles });
  });

  it("từ chối mã lạ (kể cả màu / cỡ chữ / gạch chân - WhatsApp không có), mã lặp, vị trí ngoài chữ", () => {
    assert.match(String((checkOutboxStyles([{ start: 0, len: 1, st: "x" }], "ab") as { error: string }).error), /Unknown formatting code/);
    for (const st of ["u", "c_db342e", "f_18"]) assert.ok("error" in checkOutboxStyles([{ start: 0, len: 1, st }], "ab"), st);
    assert.ok("error" in checkOutboxStyles([{ start: 0, len: 1, st: "b,b" }], "ab"));
    assert.ok("error" in checkOutboxStyles([{ start: 1, len: 5, st: "b" }], "ab"));
    assert.ok("error" in checkOutboxStyles([{ start: 0, len: 0, st: "b" }], "ab"));
    assert.ok("error" in checkOutboxStyles({ start: 0 }, "ab"));
  });

  it("chữ bị cắt khoảng trắng hai đầu: dời vị trí theo, bỏ phần rơi vào khoảng trắng", () => {
    const raw = "  Chào thử  ";
    const r = checkOutboxStyles(
      [
        { start: 0, len: 6, st: "b" }, // "  Chào" -> "Chào"
        { start: 10, len: 2, st: "i" }, // chỉ là khoảng trắng cuối -> bỏ
      ],
      raw,
    );
    assert.deepEqual(r, { styles: [{ start: 0, len: 4, st: "b" }] });
  });
});

describe("daemon gửi tin có định dạng", () => {
  it("đổi sang dấu WhatsApp: đậm / nghiêng / gạch ngang; mã WhatsApp không có (màu, cỡ, gạch chân) bỏ", () => {
    assert.equal(stylesToWhatsAppMarkup("Chào", []), "Chào");
    assert.equal(stylesToWhatsAppMarkup("Chào bạn", [{ start: 0, len: 4, st: "b,f_18" }]), "*Chào* bạn");
    assert.equal(stylesToWhatsAppMarkup("Chào bạn", [{ start: 0, len: 8, st: "b,i" }]), "*_Chào bạn_*");
    assert.equal(stylesToWhatsAppMarkup("a hủy b", [{ start: 2, len: 3, st: "s" }, { start: 0, len: 1, st: "u,c_db342e" }]), "a ~hủy~ b");
    // Khoảng trắng đầu / cuối đoạn: WhatsApp không nhận dấu dính khoảng trắng - thu đoạn lại
    assert.equal(stylesToWhatsAppMarkup("đậm  thôi", [{ start: 0, len: 5, st: "b" }]), "*đậm*  thôi");
  });

  it("vòng gửi đưa định dạng đã lưu cho hàm gửi chữ", async () => {
    const db = openArchiveDatabase(":memory:");
    const styles = [{ start: 0, len: 3, st: "lst_1" }];
    // Người nhận trong danh bạ điện thoại (cổng gửi WhatsApp chỉ gửi tới hội thoại đã có / người trong danh bạ)
    db.prepare("INSERT INTO threads (thread_id, thread_type, is_friend, updated_at) VALUES ('u-lan', 'user', 1, '2026-03-10T00:00:00.000Z')").run();
    enqueueOutboxItem(db, { threadId: "u-lan", threadType: "user", text: "Một", mode: "single", notBefore: null, batchId: null, createdBy: "dashboard", note: null, status: "approved", styles });
    const got: OutboxTextStyle[][] = [];
    const sender = new OutboxSender({
      db,
      env: parseEnv({}),
      log: createSilentLogger(),
      sendText: async (_t, _k, _text, _m, _r, s) => {
        got.push(s);
        return { msgId: "900" };
      },
      forward: async () => ({ msgId: null }),
      sleep: async () => {},
      isListenerConnected: () => true,
      isReadOnly: () => false,
      now: () => new Date("2026-03-10T07:00:00.000Z"),
      random: () => 0,
    });
    await sender.tick();
    assert.deepEqual(got, [styles]);
  });
});
