// Nhập một đoạn chat từ file "Xuất đoạn chat" của WhatsApp trên điện thoại (tin cũ hơn phần lịch sử điện thoại gửi khi
// liên kết). Trên điện thoại: mở đoạn chat > tên ở trên cùng > Xuất đoạn chat > Kèm phương tiện, rồi chép file về máy.
// Cách dùng:
//   pnpm import:chat <file .zip | _chat.txt | thư mục đã giải nén> --thread "<tên hoặc mã hội thoại>" --me "<tên WhatsApp của bạn>"
//   thêm --mdy nếu điện thoại ghi ngày kiểu tháng/ngày mà file không đủ để tự đoán; --dry-run để xem trước, không ghi gì
// Hội thoại phải có sẵn trong kho (nhắn qua lại một lần, hoặc có trong lịch sử). Tin đã có trong kho thì bỏ qua.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { activeAccountForCli } from "../accounts/active-account-for-cli.js";
import { loadOrImportAccountRegistry } from "../accounts/load-or-import-account-registry.js";
import { findAccount } from "../accounts/account-registry.js";
import { getEnv } from "../config/env.js";
import { importExportEntries } from "../importers/import-export-chat.js";
import { parseWhatsAppExportChat } from "../importers/parse-whatsapp-export-chat.js";
import { openArchiveDatabase } from "../storage/open-archive-database.js";
import { listThreads } from "../storage/thread-list-queries.js";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};
const input = args.find((a, i) => !a.startsWith("--") && !["--thread", "--me"].includes(args[i - 1] ?? ""));
if (!input || !flag("--thread")) {
  console.error('Cách dùng: pnpm import:chat <file .zip | .txt | thư mục> --thread "<tên hoặc mã hội thoại>" --me "<tên WhatsApp của bạn>" [--mdy] [--dry-run]');
  process.exit(1);
}

// Gói xuất: .zip (giải nén vào thư mục tạm), thư mục, hoặc file .txt (file kèm nằm cùng thư mục)
let dir: string;
let txtFile: string;
let tmp: string | null = null;
const abs = path.resolve(input);
if (abs.toLowerCase().endsWith(".zip")) {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wa-export-"));
  execFileSync("unzip", ["-q", "-o", abs, "-d", tmp]);
  dir = tmp;
} else if (fs.statSync(abs).isDirectory()) dir = abs;
else dir = path.dirname(abs);
if (fs.statSync(abs).isFile() && abs.toLowerCase().endsWith(".txt")) txtFile = abs;
else {
  const txts = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".txt"));
  const pick = txts.find((f) => f === "_chat.txt") ?? (txts.length === 1 ? txts[0] : undefined);
  if (!pick) {
    console.error(`Không tìm thấy file chat (.txt) trong ${dir}: ${txts.join(", ") || "không có file .txt nào"}`);
    process.exit(1);
  }
  txtFile = path.join(dir, pick);
}

const env = getEnv();
const { id, dataDir, paths } = activeAccountForCli(env);
const db = openArchiveDatabase(paths.databaseFile);
const want = flag("--thread")!;
const exact = db.prepare("SELECT thread_id, thread_type, name FROM threads WHERE thread_id = ?").get(want) as { thread_id: string; thread_type: string; name: string | null } | undefined;
let target = exact ? { threadId: exact.thread_id, threadType: exact.thread_type as "user" | "group", threadName: exact.name } : null;
if (!target) {
  const found = listThreads(db, { query: want, limit: 10 });
  if (found.length !== 1) {
    console.error(found.length ? `"${want}" khớp ${found.length} hội thoại - ghi rõ hơn, hoặc dùng mã:` : `Không có hội thoại nào khớp "${want}" trong kho.`);
    for (const t of found) console.error(`  ${t.threadId}  ${t.name ?? ""}`);
    process.exit(1);
  }
  target = { threadId: found[0]!.threadId, threadType: found[0]!.threadType as "user" | "group", threadName: found[0]!.name };
}
const me = flag("--me") ?? findAccount(loadOrImportAccountRegistry(dataDir), id)?.displayName ?? null;
if (!me) {
  console.error('Cần --me "<tên WhatsApp của bạn>" (đúng tên đứng trước dấu ":" ở các tin của bạn trong file xuất).');
  process.exit(1);
}

const parsed = parseWhatsAppExportChat(fs.readFileSync(txtFile, "utf-8"), { dateOrder: args.includes("--mdy") ? "mdy" : "dmy" });
const senders = new Map<string, number>();
for (const e of parsed.entries) if (e.sender) senders.set(e.sender, (senders.get(e.sender) ?? 0) + 1);
console.log(`File: ${path.basename(txtFile)} (${parsed.format === "ios" ? "iPhone" : "Android"}, ngày kiểu ${parsed.dateOrder === "dmy" ? "ngày/tháng" : "tháng/ngày"}), ${parsed.entries.length} dòng`);
console.log(`Vào hội thoại: ${target.threadName ?? target.threadId} (${target.threadId})`);
console.log(`Người gửi: ${[...senders].map(([n, c]) => `${n}${n.toLowerCase() === me.toLowerCase() ? " (bạn)" : ""}: ${c}`).join(", ")}`);
if (![...senders.keys()].some((n) => n.toLowerCase() === me.toLowerCase())) console.warn(`Chú ý: không dòng nào của "${me}" - kiểm lại --me.`);

if (args.includes("--dry-run")) {
  console.log("--dry-run: không ghi gì.");
} else {
  const r = importExportEntries(db, { entries: parsed.entries, target, meName: me, timeZone: env.ARCHIVE_TIMEZONE, filesDir: dir, mediaDir: paths.mediaDir });
  console.log(`Đã nhập ${r.imported} tin (${r.firstAt ?? "-"} -> ${r.lastAt ?? "-"}), bỏ qua ${r.alreadyInArchive} tin đã có; file: ${r.files} chép vào kho, ${r.filesMissing} không có trong bản xuất.`);
}
db.close();
if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
