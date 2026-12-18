// Chạy lại nhật ký sự kiện thô vào kho - dùng sau khi sửa bộ chuẩn hóa.
// Tin đã có: cập nhật cột suy ra (giữ nguồn + giờ nhận cũ). Tin mới: ghi source = journal_replay.
// Chạy cho số đang dùng trên dashboard. Cách dùng: pnpm replay-journal   (nên tắt daemon trước)
import { activeAccountForCli } from "../accounts/active-account-for-cli.js";
import { getEnv } from "../config/env.js";
import { ingestArchiveEvent, type ArchiveEvent } from "../archive/archive-event-ingestor.js";
import { listJournalFiles, readJournalFile } from "../archive/raw-event-journal.js";
import { createLogger } from "../shared/logger.js";
import { openArchiveDatabase } from "../storage/open-archive-database.js";

const KINDS = new Set<ArchiveEvent["kind"]>(["messages", "message_updates", "message_deletes", "reactions", "contacts", "groups", "group_participants", "lid_mappings"]);

const env = getEnv();
const { paths } = activeAccountForCli(env);
const log = createLogger({ name: "replay-journal", level: env.LOG_LEVEL });
const db = openArchiveDatabase(paths.databaseFile);

const files = listJournalFiles(paths.journalDir);
if (files.length === 0) {
  console.log(`Không có nhật ký nào trong ${paths.journalDir}`);
  process.exit(0);
}

const total = { events: 0, stored: 0, recalls: 0, edits: 0, reactions: 0, skipped: 0, badLines: 0 };
// Hai lượt: lượt đầu dựng danh bạ + cặp LID (để lượt sau quy mã về số điện thoại đúng), lượt sau ghi tin
for (const pass of ["directory", "messages"] as const) {
  for (const file of files) {
    for await (const record of readJournalFile(file, (lineNo) => {
      if (pass === "messages") total.badLines++;
      log.warn({ file, lineNo }, "Dòng nhật ký hỏng, bỏ qua");
    })) {
      const event = record.payload as ArchiveEvent | null;
      if (!event || !KINDS.has(event.kind)) continue;
      const isDirectory = event.kind === "contacts" || event.kind === "groups" || event.kind === "lid_mappings" || event.kind === "group_participants";
      if ((pass === "directory") !== isDirectory) continue;
      total.events++;
      const stats = ingestArchiveEvent(db, event, new Date(record.at), log, "journal_replay");
      total.stored += stats.stored;
      total.recalls += stats.recalls;
      total.edits += stats.edits;
      total.reactions += stats.reactions;
      total.skipped += stats.skipped;
    }
  }
}
db.close();
console.log(
  `Xong ${files.length} file: ${total.events} sự kiện, ${total.stored} tin, ${total.recalls} xóa với mọi người, ${total.edits} sửa, ` +
    `${total.reactions} cảm xúc, ${total.skipped} bỏ qua, ${total.badLines} dòng hỏng.`,
);
