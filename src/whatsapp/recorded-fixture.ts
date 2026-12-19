import type { ArchiveEvent } from "../archive/archive-event-ingestor.js";
import { findLeaks, WaAnonymizer } from "./anonymize-wa-event.js";
import { normalizeWhatsAppMessage, type NormalizeContext } from "./normalize-whatsapp-message.js";

/** Một file fixture: sự kiện thật đã ẩn danh, ghi ở P1 từ số phụ (src/whatsapp/fixtures/*.json) */
export type RecordedFixture = {
  recordedAt: string;
  baileysVersion: string;
  /** Mã của mình (đã ẩn danh) - để chuẩn hóa đúng tin mình gửi */
  selfJid: string;
  selfLid: string | null;
  events: ArchiveEvent[];
};

/** Loại của một tin thô (msgType sau chuẩn hóa, hoặc recall / edit / reaction / skip) */
export function rawKind(raw: unknown, ctx: NormalizeContext): string {
  const r = normalizeWhatsAppMessage(raw, ctx) as { kind: string; message?: { msgType: string } };
  return r.kind === "message" ? r.message!.msgType : r.kind;
}

/**
 * Chọn mẫu từ nhật ký thô: mỗi loại tin giữ tối đa `perKind` tin (đủ để test, ít dữ liệu nhất), mỗi loại sự kiện khác
 * (danh bạ, nhóm, cảm xúc...) tối đa `perKind` sự kiện, danh sách cắt còn tối đa 5 phần tử.
 */
export function sampleEvents(events: ArchiveEvent[], ctx: NormalizeContext, perKind = 3): ArchiveEvent[] {
  const seen = new Map<string, number>();
  const take = (k: string) => {
    const n = seen.get(k) ?? 0;
    if (n >= perKind) return false;
    seen.set(k, n + 1);
    return true;
  };
  const out: ArchiveEvent[] = [];
  for (const e of events) {
    if (e.kind === "messages") {
      const picked = e.messages.filter((m) => take(`msg:${e.source}:${rawKind(m, ctx)}`));
      if (picked.length) out.push({ ...e, messages: picked });
    } else if (take(`event:${e.kind}`)) {
      const trim = <T,>(xs: T[]) => xs.slice(0, 5);
      if (e.kind === "contacts") out.push({ ...e, contacts: trim(e.contacts) });
      else if (e.kind === "groups") out.push({ ...e, groups: trim(e.groups) });
      else if (e.kind === "lid_mappings") out.push({ ...e, mappings: trim(e.mappings) });
      else out.push(e);
    }
  }
  return out;
}

/** Ẩn danh cả loạt bằng MỘT bộ ẩn danh (mã nhất quán giữa các sự kiện); trả kèm danh sách chữ còn lộ (phải rỗng) */
export function anonymizeFixture(f: RecordedFixture): { fixture: RecordedFixture; leaks: string[] } {
  const a = new WaAnonymizer();
  a.prime([f.selfJid, f.selfLid, ...f.events]);
  const fixture: RecordedFixture = {
    recordedAt: f.recordedAt.slice(0, 10),
    baileysVersion: f.baileysVersion,
    selfJid: a.anonymize(f.selfJid),
    selfLid: f.selfLid ? a.anonymize(f.selfLid) : null,
    events: f.events.map((e) => a.anonymize(e)),
  };
  return { fixture, leaks: findLeaks(f, fixture) };
}
