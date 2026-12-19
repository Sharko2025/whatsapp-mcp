import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ArchiveEvent } from "../archive/archive-event-ingestor.js";
import { ingestArchiveEvent } from "../archive/archive-event-ingestor.js";
import { createSilentLogger } from "../shared/logger.js";
import { listThreads } from "../storage/message-read-queries.js";
import { openArchiveDatabase } from "../storage/open-archive-database.js";
import { setMeta } from "../storage/thread-directory-store.js";
import { FakeWhatsApp } from "./fake-whatsapp.js";
import { anonymizeFixture, sampleEvents } from "./recorded-fixture.js";

const SELF = "84911112222@s.whatsapp.net";
const MAI = "84933334444@s.whatsapp.net";

function journal(): ArchiveEvent[] {
  const fake = new FakeWhatsApp({ selfJid: SELF });
  const texts = Array.from({ length: 6 }, (_, i) => fake.buildIncoming({ from: MAI, pushName: "Lê Thị Mai", message: { conversation: `Mai nhắn lần ${i} về đơn hàng Hà Nội` } }));
  const doc = fake.buildIncoming({ from: MAI, message: { documentMessage: { mimetype: "application/pdf", fileName: "Bao gia Mai.pdf", mediaKey: { type: "Buffer", data: "a2V5a2V5a2V5" } } } });
  return [
    { kind: "contacts", contacts: Array.from({ length: 9 }, (_, i) => ({ id: `8493333000${i}@s.whatsapp.net`, name: `Khách Mai ${i}` })) },
    { kind: "messages", source: "history_sync", messages: [...texts, doc] },
    { kind: "messages", source: "live", messages: [fake.buildIncoming({ from: MAI, message: { conversation: "Mai đây, gọi lại nhé" } })] },
  ];
}

describe("ghi fixture từ nhật ký (P1): lấy mẫu -> ẩn danh -> soát -> vào kho", () => {
  it("mỗi loại tin tối đa N tin, danh bạ cắt còn 5, giữ thứ tự sự kiện", () => {
    const s = sampleEvents(journal(), { selfJid: SELF, selfLid: null, resolve: (j) => j }, 3);
    assert.deepEqual(s.map((e) => e.kind), ["contacts", "messages", "messages"]);
    assert.equal((s[0] as { contacts: unknown[] }).contacts.length, 5);
    assert.equal((s[1] as { messages: unknown[] }).messages.length, 4, "3 tin chữ + 1 tài liệu");
  });

  it("bản ẩn danh không lộ gì và vẫn vào kho được, tin mình / người khác đúng chỗ", () => {
    const s = sampleEvents(journal(), { selfJid: SELF, selfLid: null, resolve: (j) => j }, 3);
    const { fixture, leaks } = anonymizeFixture({ recordedAt: "2026-12-20T10:00:00.000Z", baileysVersion: "7.2.3", selfJid: SELF, selfLid: null, events: s });
    assert.deepEqual(leaks, []);
    const json = JSON.stringify(fixture);
    for (const secret of ["Mai", "Hà Nội", "84911112222", "84933334444", "a2V5"]) assert.ok(!json.includes(secret), secret);
    assert.equal(fixture.recordedAt, "2026-12-20");
    const db = openArchiveDatabase(":memory:");
    setMeta(db, "self_uid", fixture.selfJid);
    for (const e of fixture.events) ingestArchiveEvent(db, e, new Date(), createSilentLogger());
    const threads = listThreads(db, { limit: 10 });
    assert.equal(threads.length, 1);
    assert.match(threads[0]!.threadId, /^849000\d+@s\.whatsapp\.net$/);
  });
});
