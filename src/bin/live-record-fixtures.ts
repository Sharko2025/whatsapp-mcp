// P1: lấy mẫu sự kiện THẬT từ nhật ký thô của số đang dùng, ẩn danh, ghi thành fixture cho test L1.
// Cách dùng: pnpm live:record-fixtures [số tin mỗi loại, mặc định 3]
// Ghi ra src/whatsapp/fixtures/recorded-<ngày>.json. Repo CÔNG KHAI: lệnh tự soát, còn chữ nào của bản gốc thì KHÔNG
// ghi gì và in ra để xem. Trước khi commit vẫn mở file ra đọc lại.
import fs from "node:fs";
import path from "node:path";
import { activeAccountForCli } from "../accounts/active-account-for-cli.js";
import type { ArchiveEvent } from "../archive/archive-event-ingestor.js";
import { listJournalFiles, readJournalFile } from "../archive/raw-event-journal.js";
import { getEnv, PROJECT_ROOT } from "../config/env.js";
import { openArchiveDatabase } from "../storage/open-archive-database.js";
import { getMeta } from "../storage/thread-directory-store.js";
import { anonymizeFixture, rawKind, sampleEvents } from "../whatsapp/recorded-fixture.js";

const perKind = Number(process.argv[2] ?? 3);
const { paths } = activeAccountForCli(getEnv());
const db = openArchiveDatabase(paths.databaseFile);
const selfJid = getMeta(db, "self_uid");
const selfLid = getMeta(db, "self_lid");
db.close();
if (!selfJid) {
  console.error("Kho chưa có mã của mình (self_uid) - số này chưa từng chạy daemon.");
  process.exit(1);
}

const events: ArchiveEvent[] = [];
for (const file of listJournalFiles(paths.journalDir)) {
  for await (const r of readJournalFile(file, (n) => console.warn(`bỏ dòng hỏng ${path.basename(file)}:${n}`))) events.push(r.payload as ArchiveEvent);
}
if (!events.length) {
  console.error(`Nhật ký trống (${paths.journalDir}).`);
  process.exit(1);
}

const ctx = { selfJid, selfLid, resolve: (j: string) => j };
const sample = sampleEvents(events, ctx, perKind);
const baileysVersion = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, "node_modules", "baileys", "package.json"), "utf-8")).version as string;
const { fixture, leaks } = anonymizeFixture({ recordedAt: new Date().toISOString(), baileysVersion, selfJid, selfLid, events: sample });
if (leaks.length) {
  console.error(`DỪNG: bản ẩn danh còn ${leaks.length} chữ của bản gốc - không ghi gì. Sửa src/whatsapp/anonymize-wa-event.ts rồi chạy lại.`);
  for (const l of leaks.slice(0, 50)) console.error(`  - ${l}`);
  process.exit(1);
}

const kinds = new Map<string, number>();
for (const e of sample) {
  if (e.kind === "messages") for (const m of e.messages) kinds.set(rawKind(m, ctx), (kinds.get(rawKind(m, ctx)) ?? 0) + 1);
  else kinds.set(`(${e.kind})`, (kinds.get(`(${e.kind})`) ?? 0) + 1);
}
const out = path.join(PROJECT_ROOT, "src", "whatsapp", "fixtures", `recorded-${fixture.recordedAt}.json`);
fs.writeFileSync(out, `${JSON.stringify(fixture, null, 1)}\n`);
console.log(`Đã ghi ${path.relative(PROJECT_ROOT, out)}: ${sample.length} sự kiện từ ${events.length} trong nhật ký.`);
for (const [k, n] of [...kinds].sort()) console.log(`  ${k}: ${n}`);
console.log("Mở file đọc lại một lượt trước khi commit (repo công khai).");
