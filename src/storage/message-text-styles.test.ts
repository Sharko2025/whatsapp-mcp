import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseWhatsAppFormatting, markdownToWhatsApp } from "../archive/whatsapp-text-format.js";
import { sampleMessage } from "./archive-store-test-helpers.js";
import { readThread } from "./message-read-queries.js";
import { upsertMessage } from "./message-write-store.js";
import { openArchiveDatabase } from "./open-archive-database.js";

const span = (start: number, end: number, o: Record<string, boolean>) => ({ start, end, bold: false, italic: false, underline: false, strike: false, color: null, size: null, ...o });

describe("định dạng chữ WhatsApp", () => {
  it("*đậm* _nghiêng_ ~gạch~ `mã`: bỏ dấu, ra đoạn tô đúng chỗ", () => {
    const r = parseWhatsAppFormatting("Họp *9h* _mai_ ~hủy~ `phòng A`");
    assert.equal(r.text, "Họp 9h mai hủy phòng A");
    assert.deepEqual(r.spans, [span(4, 6, { bold: true }), span(7, 10, { italic: true }), span(11, 14, { strike: true }), span(15, 22, { mono: true })]);
  });

  it("lồng nhau và khối mã", () => {
    const r = parseWhatsAppFormatting("*_rất quan trọng_*\n```a*b*c```");
    assert.equal(r.text, "rất quan trọng\na*b*c");
    assert.deepEqual(r.spans[0], span(0, 14, { bold: true, italic: true }));
    assert.deepEqual(r.spans[1], span(15, 20, { mono: true }));
  });

  it("không khớp luật WhatsApp thì giữ nguyên ký tự (2*3*4, dấu dính khoảng trắng, xuống dòng giữa chừng, email)", () => {
    for (const t of ["2*3*4 = 24", "* không đậm *", "*dòng\nhai*", "a_b_c@x.vn", "giá 5*"]) {
      assert.deepEqual(parseWhatsAppFormatting(t), { text: t, spans: [] }, t);
    }
  });

  it("markdown Claude hay viết -> cú pháp WhatsApp", () => {
    assert.equal(markdownToWhatsApp("**đậm** và _nghiêng_ và ~~gạch~~"), "*đậm* và _nghiêng_ và ~gạch~");
    assert.equal(markdownToWhatsApp("*đậm kiểu WhatsApp* giữ nguyên"), "*đậm kiểu WhatsApp* giữ nguyên");
    assert.equal(markdownToWhatsApp("2*3*4 và 5**6"), "2*3*4 và 5**6");
  });

  it("đọc từ kho: chữ đã bỏ dấu + đoạn tô; DB giữ chữ gốc (tìm kiếm vẫn khớp)", () => {
    const db = openArchiveDatabase(":memory:");
    upsertMessage(db, sampleMessage({ text: "Nhớ *mang áo ấm* nhé" }), { source: "live", receivedAt: "2026-10-28T03:00:00.000Z" });
    const [m] = readThread(db, { threadId: "u-lan", threadType: "user", limit: 5 });
    assert.equal(m!.text, "Nhớ mang áo ấm nhé");
    assert.deepEqual(m!.textStyles, [span(4, 14, { bold: true })]);
    assert.equal((db.prepare("SELECT text FROM messages").get() as { text: string }).text, "Nhớ *mang áo ấm* nhé");
  });
});
