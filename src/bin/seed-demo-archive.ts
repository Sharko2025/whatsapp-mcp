// Tạo kho DEMO (dữ liệu giả) để xem dashboard khi chưa liên kết số WhatsApp nào.
// LUÔN ghi vào data/accounts/demo, không bao giờ đụng account thật. Tin giả có ĐÚNG dạng WAMessage của Baileys và đi
// qua bộ chuẩn hóa + ghi kho thật (như tin nghe trực tiếp).
// Cách dùng: pnpm seed-demo   rồi mở dashboard, vào Tài khoản WhatsApp, chuyển sang số "demo"
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { loadOrImportAccountRegistry } from "../accounts/load-or-import-account-registry.js";
import { writeAccountRegistry } from "../accounts/account-registry.js";
import { ingestArchiveEvent } from "../archive/archive-event-ingestor.js";
import { accountPaths, resolveDataDir } from "../config/account-paths.js";
import { getEnv } from "../config/env.js";
import { createSilentLogger } from "../shared/logger.js";
import { claimNextAttachment, markAttachmentDone } from "../storage/attachment-queue-store.js";
import { recordConnectionEvent } from "../storage/connection-event-store.js";
import { openArchiveDatabase } from "../storage/open-archive-database.js";
import { enqueueOutboxItem } from "../storage/outbox-store.js";
import { setMeta } from "../storage/thread-directory-store.js";

// Lấy DATA_DIR, múi giờ... từ .env nếu có; số luôn là "demo"
const env = getEnv();
const dataDir = resolveDataDir(env);
const paths = accountPaths(dataDir, "demo");
// Chỉ xóa thư mục do CHÍNH lệnh này tạo (có file đánh dấu). Ai đó lỡ liên kết số thật
// dưới tên "demo" thì từ chối, không xóa mất khóa và kho thật.
const MARKER = path.join(paths.root, ".demo-archive-marker");
if (fs.existsSync(paths.root)) {
  if (!fs.existsSync(MARKER) || fs.existsSync(paths.credentialsFile)) {
    console.error(`${paths.root} đã tồn tại và không phải kho demo (hoặc đã liên kết thật). Không xóa gì cả.`);
    process.exit(1);
  }
  fs.rmSync(paths.root, { recursive: true, force: true });
}
fs.mkdirSync(paths.root, { recursive: true });
fs.writeFileSync(MARKER, "Kho demo do pnpm seed-demo tạo. Xóa file này nếu muốn giữ thư mục.\n");
const db = openArchiveDatabase(paths.databaseFile);


const SELF = "84900000000@s.whatsapp.net";
const FRIENDS = [
  ["84901110001@s.whatsapp.net", "Khúc Thị Ngạn"],
  ["84901110002@s.whatsapp.net", "Quế Văn Minh"],
  ["84901110003@s.whatsapp.net", "Trác Thị Khuê"],
  ["84901110004@s.whatsapp.net", "Lư Văn Thoại"],
] as const;
const GROUPS = [
  ["120363000000000001@g.us", "Nhà Lư mình"],
  ["120363000000000002@g.us", "Nhóm Dự Án Mẫu"],
  ["120363000000000003@g.us", "Hội bạn cấp 3"],
] as const;
const LINES = [
  "Chào anh, hôm nay anh rảnh không?",
  "Mai đi Bàu Lý nhé, nhớ mang *áo ấm*",
  "Ok để em kiểm tra lại rồi báo anh",
  "Báo giá tháng này em gửi trong file nhé",
  "Họp lúc _9h sáng mai_ ở phòng lớn",
  "Cảm ơn nha, mai gửi tiếp!",
  "Tối nay ăn gì đây cả nhà?",
  "Đã chuyển khoản rồi nha",
  "Hẹn cà phê cuối tuần",
  "Ảnh hôm qua đây",
];

setMeta(db, "self_uid", SELF);
setMeta(db, "self_display_name", "Tôi (demo)");
const log = createSilentLogger();
const receivedAt = new Date();
ingestArchiveEvent(db, { kind: "contacts", contacts: FRIENDS.map(([id, name]) => ({ id, name, notify: name.split(" ").at(-1) })) }, receivedAt, log);
ingestArchiveEvent(
  db,
  { kind: "groups", groups: GROUPS.map(([id, subject]) => ({ id, subject, participants: [{ id: SELF }, ...FRIENDS.map(([f]) => ({ id: f }))] })) },
  receivedAt,
  log,
);

const now = Math.floor(Date.now() / 1000);
let seq = 1;
const newId = () => `3EB0DEMO${String(seq++).padStart(12, "0")}`;
const threads = [...FRIENDS.map(([id, name]) => ({ id, name, type: "user" as const })), ...GROUPS.map(([id, name]) => ({ id, name, type: "group" as const }))];
const messages: Array<Record<string, unknown>> = [];
const history: Array<Record<string, unknown>> = [];

for (let i = 0; i < 360; i++) {
  const t = threads[i % threads.length]!;
  const ts = now - Math.round((360 - i) * (2 * 3600 * Math.random() + 600));
  const fromMe = i % 3 === 0;
  const member = FRIENDS[i % FRIENDS.length]!;
  const id = newId();
  const key = t.type === "group" ? { remoteJid: t.id, fromMe, id, participant: fromMe ? undefined : member[0] } : { remoteJid: t.id, fromMe, id };
  let message: Record<string, unknown>;
  if (i % 17 === 0) message = { imageMessage: { caption: LINES[i % LINES.length], mimetype: "image/svg+xml", directPath: `/demo/${i}` } };
  else if (i % 29 === 0) message = { documentMessage: { fileName: `bao-cao-thang-${(i % 12) + 1}.txt`, mimetype: "text/plain", fileLength: 120, directPath: `/demo/${i}` } };
  else if (i % 23 === 0 && t.type === "group")
    message = { extendedTextMessage: { text: `@${member[0].split("@")[0]} xem giúp anh nhé`, contextInfo: { mentionedJid: [member[0]] } } };
  else if (i % 31 === 0) message = { locationMessage: { degreesLatitude: 10.7769, degreesLongitude: 106.7009, name: "Nhà hát Thành phố", address: "Quận 1, TP.HCM" } };
  else if (i % 37 === 0) message = { extendedTextMessage: { text: "Xem bài này nè https://example.com/bai-viet", matchedText: "https://example.com/bai-viet", title: "Bài viết mẫu", description: "Mô tả ngắn của trang" } };
  else if (i % 43 === 0 && t.type === "group") message = { pollCreationMessageV3: { name: "Thứ mấy đi ăn?", options: [{ optionName: "Thứ 6" }, { optionName: "Thứ 7" }, { optionName: "Chủ nhật" }], selectableOptionsCount: 1 } };
  else message = { conversation: LINES[i % LINES.length] };
  const m = { key, messageTimestamp: ts, pushName: fromMe ? undefined : t.type === "user" ? t.name : member[1], message };
  (i < 20 ? history : messages).push(m);
  // Vài tin bị xóa với mọi người, vài tin có cảm xúc, một tin được sửa
  if (i % 41 === 0) messages.push({ key: { ...key, id: newId() }, messageTimestamp: ts + 30, message: { protocolMessage: { key, type: 0 } } });
  if (i % 13 === 0 && !fromMe) messages.push({ key: { remoteJid: t.id, fromMe: true, id: newId() }, messageTimestamp: ts + 60, message: { reactionMessage: { key, text: "❤️", senderTimestampMs: (ts + 60) * 1000 } } });
  if (i === 100) messages.push({ key: { ...key, id: newId() }, messageTimestamp: ts + 90, message: { protocolMessage: { key, type: 14, editedMessage: { conversation: "Tin này đã được sửa (demo)" } } } });
}
// Thông báo nhóm
messages.push({ key: { remoteJid: GROUPS[1][0], fromMe: false, id: newId(), participant: FRIENDS[1][0] }, messageTimestamp: now - 7200, messageStubType: 27, messageStubParameters: [FRIENDS[3][0]] });
messages.push({ key: { remoteJid: GROUPS[2][0], fromMe: false, id: newId(), participant: FRIENDS[0][0] }, messageTimestamp: now - 3600, messageStubType: 21, messageStubParameters: ["Hội bạn cấp 3 (2026)"] });
messages.push({ key: { remoteJid: FRIENDS[2][0], fromMe: false, id: newId() }, messageTimestamp: now - 1800, messageStubType: 40 });
// Cuộc gọi đã nghe (có thời lượng), sticker và tin trả lời sticker - chữ tự sinh hiện theo ngôn ngữ người đọc
messages.push({ key: { remoteJid: FRIENDS[2][0], fromMe: false, id: newId() }, messageTimestamp: now - 2400, message: { callLogMesssage: { isVideo: false, callOutcome: "CONNECTED", durationSecs: 125 } } });
const stickerKey = { remoteJid: FRIENDS[2][0], fromMe: false, id: newId() };
messages.push({ key: stickerKey, messageTimestamp: now - 1700, pushName: FRIENDS[2][1], message: { stickerMessage: { mimetype: "image/webp", directPath: "/demo/sticker-1" } } });
messages.push({
  key: { remoteJid: FRIENDS[2][0], fromMe: true, id: newId() },
  messageTimestamp: now - 1650,
  message: { extendedTextMessage: { text: "Dễ thương quá 😄", contextInfo: { stanzaId: stickerKey.id, participant: FRIENDS[2][0], quotedMessage: { stickerMessage: {} } } } },
});

ingestArchiveEvent(db, { kind: "messages", messages: history, source: "history_sync" }, receivedAt, log);
ingestArchiveEvent(db, { kind: "messages", messages: messages.sort((a, b) => Number(a.messageTimestamp) - Number(b.messageTimestamp)), source: "live" }, receivedAt, log);

// "Tải" media giả: ảnh SVG có chữ, file chữ thường
for (let a = claimNextAttachment(db, new Date().toISOString()); a; a = claimNextAttachment(db, new Date().toISOString())) {
  // Sticker demo cũng là ảnh (SVG) để khung chat hiện được
  const isPhoto = a.kind === "photo" || a.kind === "sticker";
  const body = isPhoto
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320"><rect width="100%" height="100%" fill="#${crypto.randomBytes(3).toString("hex")}"/><text x="24" y="170" font-size="36" fill="#fff">Ảnh demo #${a.id}</text></svg>`
    : `Báo cáo demo #${a.id}\nDữ liệu giả để xem giao diện.\n`;
  const sha = crypto.createHash("sha256").update(body).digest("hex");
  const rel = `${sha.slice(0, 2)}/${sha}${isPhoto ? ".svg" : ".txt"}`;
  fs.mkdirSync(path.join(paths.mediaDir, sha.slice(0, 2)), { recursive: true });
  fs.writeFileSync(path.join(paths.mediaDir, rel), body);
  markAttachmentDone(db, a.id, { localPath: rel, sha256: sha, sizeBytes: Buffer.byteLength(body), mime: isPhoto ? "image/svg+xml" : "text/plain; charset=utf-8" });
}

// Lịch sử kết nối có một khoảng thủng, và hàng đợi đủ trạng thái
const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();
recordConnectionEvent(db, "connected", { at: hoursAgo(72) });
recordConnectionEvent(db, "closed", { at: hoursAgo(30), code: 428, detail: "Connection Closed" });
recordConnectionEvent(db, "connected", { at: hoursAgo(29) });
const queue = (threadId: string, text: string, status: "draft" | "approved", mode: "single" | "batch" = "single") =>
  enqueueOutboxItem(db, { threadId, threadType: threadId.endsWith("@g.us") ? "group" : "user", text, mode, notBefore: null, batchId: mode === "batch" ? "demo-batch" : null, createdBy: "mcp", note: "demo", status });
queue(FRIENDS[0][0], "Nháp: chúc mừng sinh nhật Ngạn!", "draft");
queue(FRIENDS[1][0], "Anh Minh ơi, mai họp lúc mấy giờ ạ?", "draft");
const sent = queue(FRIENDS[2][0], "Đã nhận được tài liệu, cảm ơn chị", "approved");
db.prepare("UPDATE outbox SET status = 'sent', sending_started_at = ?, finished_at = ?, sent_msg_id = '1' WHERE id = ?").run(hoursAgo(5), hoursAgo(5), sent);
const failed = queue(FRIENDS[3][0], "Tin này gửi hỏng (demo)", "approved");
db.prepare("UPDATE outbox SET status = 'failed', error = 'Demo: lỗi mạng', finished_at = ? WHERE id = ?").run(hoursAgo(3), failed);
setMeta(db, "daemon_session_state", "logged_out");
db.close();

console.log(`Đã tạo kho demo tại ${paths.root}`);
// Thêm "demo" vào danh sách số (không đổi số đang dùng, trừ khi chưa có số nào)
const registry = loadOrImportAccountRegistry(dataDir);
if (!registry.accounts.some((a) => a.id === "demo")) {
  writeAccountRegistry(dataDir, {
    activeAccountId: registry.activeAccountId ?? "demo",
    accounts: [...registry.accounts, { id: "demo", uid: null, displayName: "Dữ liệu mẫu", avatarUrl: null, addedAt: new Date().toISOString(), lastActiveAt: null, readOnly: false }],
  });
}
console.log('Xem: chạy "pnpm start", mở dashboard, vào Tài khoản WhatsApp và chuyển sang số "demo" (nếu chưa ở đó).');
