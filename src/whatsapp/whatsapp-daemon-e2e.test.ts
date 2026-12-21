import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { listJournalFiles } from "../archive/raw-event-journal.js";
import { accountPaths } from "../config/account-paths.js";
import { parseEnv } from "../config/env-schema.js";
import { openAccountDatabaseForDaemon } from "../daemon/prepare-account-database.js";
import { WhatsAppAccountManager } from "../daemon/whatsapp-account-manager.js";
import { startArchiveDaemon } from "../daemon/start-archive-daemon.js";
import { enqueueSingle } from "../outbox/enqueue-outbox-request.js";
import { createSilentLogger } from "../shared/logger.js";
import { getAttachment } from "../storage/attachment-queue-store.js";
import { listThreads, readThread } from "../storage/message-read-queries.js";
import { getOutboxItem } from "../storage/outbox-store.js";
import { getKillSwitch, setKillSwitch } from "../storage/send-control-store.js";
import { getMeta } from "../storage/thread-directory-store.js";
import { FakeWhatsAppConnector, type FakeWhatsApp } from "./fake-whatsapp.js";

/**
 * Tầng L2: cả daemon (liên kết -> listener -> nhật ký -> kho -> tải media -> hàng đợi -> cổng gửi -> gửi) chạy trên
 * WhatsApp GIẢ. Không mạng, không số điện thoại.
 */
const SELF = "84900000001@s.whatsapp.net";
const LAN = "84901110001@s.whatsapp.net";
const STRANGER = "84909990009@s.whatsapp.net";
const GROUP = "120363000000000001@g.us";
const OLD_GROUP = "120363000000000002@g.us";

async function waitFor<T>(fn: () => T | null | undefined | false, what: string, timeoutMs = 10_000): Promise<T> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() > until) throw new Error(`Hết giờ chờ: ${what}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

describe("daemon trên WhatsApp giả (L2)", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "wa-e2e-"));
  const env = parseEnv({ DATA_DIR: dataDir, SEND_SINGLE_MIN_GAP_SECONDS: "0", WHATSAPP_LOGIN_COOLDOWN_SECONDS: "0", DIRECTORY_CONTACT_LOOKUP_GAP_SECONDS: "1" });
  const log = createSilentLogger();
  const keyHex = crypto.randomBytes(32).toString("hex");
  const connector = new FakeWhatsAppConnector({ selfJid: SELF, selfName: "Tôi" });
  const manager = new WhatsAppAccountManager({
    env,
    dataDir,
    keyHex,
    log,
    registry: { activeAccountId: null, accounts: [] },
    openDb: (file) => openAccountDatabaseForDaemon(file, env, log),
    io: { connector, startArchiveDaemon },
  });
  let fake: FakeWhatsApp;
  const ctx = () => manager.active()!;
  const db = () => ctx().db;

  before(async () => {
    // Lịch sử tới NGAY khi phiên đầu tiên sau liên kết vừa mở - trước khi listener kịp gắn (WhatsApp chỉ gửi một lần)
    connector.onConnected = (conn) => {
      connector.onConnected = null;
      conn.sendHistory(
        [
          conn.buildIncoming({ from: LAN, message: { conversation: "tin cũ từ lịch sử" }, pushName: "Lan" }),
          conn.buildIncoming({ from: LAN, group: OLD_GROUP, message: { conversation: "tin cũ trong nhóm" }, pushName: "Lan" }),
        ],
        { contacts: [{ id: LAN, name: "Lan (danh bạ)", notify: "Lan" }], chats: [{ id: OLD_GROUP, name: "Nhóm Cũ" }, { id: LAN }] },
      );
    };
    manager.startLink();
    await waitFor(() => manager.status().qrImageBase64, "mã QR");
    assert.equal(manager.status().state, "qr_pending");
    connector.completeLink();
    await waitFor(() => manager.status().state === "running", "phiên chạy sau khi liên kết");
    fake = connector.current!;
    assert.equal(connector.connections.length, 1, "liên kết không mở phiên riêng: chỉ một phiên, mở từ thư mục số");
  });

  after(() => manager.shutdown());

  it("liên kết: thêm số mới Chỉ đọc, lưu mã của mình, khóa nằm trong thư mục số", () => {
    const a = manager.accounts();
    assert.equal(a.length, 1);
    assert.equal(a[0]!.id, "84900000001");
    assert.equal(a[0]!.readOnly, true);
    assert.equal(getMeta(db(), "self_uid"), SELF);
    assert.ok(fs.existsSync(accountPaths(dataDir, "84900000001").credentialsFile));
    assert.equal(fs.readdirSync(path.join(dataDir, "linking")).length, 0);
  });

  it("đợt lịch sử tới trước khi listener gắn vẫn vào kho (history_sync), tên trong danh bạ thắng", () => {
    const t = listThreads(db(), { limit: 10 }).find((x) => x.threadId === LAN);
    assert.ok(t);
    assert.equal(t.name, "Lan (danh bạ)");
    const msgs = readThread(db(), { threadId: LAN, threadType: "user", limit: 10 });
    assert.equal(msgs[0]!.source, "history_sync");
    const group = listThreads(db(), { limit: 10 }).find((x) => x.threadId === OLD_GROUP);
    assert.equal(group?.name, "Nhóm Cũ", "tên nhóm lấy từ danh sách hội thoại của đợt lịch sử");
  });

  it("tin tới: ghi nhật ký TRƯỚC, vào kho, sửa / xóa / cảm xúc áp đúng tin", async () => {
    const m = fake.receiveText({ from: LAN, text: "*Chào* anh", pushName: "Lan" });
    const key = m.key as { id: string; remoteJid: string; fromMe: boolean };
    const row = await waitFor(() => readThread(db(), { threadId: LAN, threadType: "user", limit: 10 }).find((x) => x.msgId === key.id), "tin tới");
    assert.equal(row.text, "Chào anh");
    assert.ok(row.textStyles.some((s) => s.bold));
    assert.ok(listJournalFiles(ctx().paths.journalDir).length >= 1);

    fake.receiveEdit({ from: LAN, target: key, text: "Chào anh nhé" });
    fake.receiveReaction({ from: LAN, target: key, emoji: "👍" });
    const edited = readThread(db(), { threadId: LAN, threadType: "user", limit: 10 }).find((x) => x.msgId === key.id)!;
    assert.equal(edited.text, "Chào anh nhé");
    assert.ok(edited.editedAt);
    assert.deepEqual(edited.reactions.map((r) => r.icon), ["👍"]);
    // Đổi cảm xúc: WhatsApp mỗi người một cảm xúc
    fake.receiveReaction({ from: LAN, target: key, emoji: "❤️" });
    assert.deepEqual(readThread(db(), { threadId: LAN, threadType: "user", limit: 10 }).find((x) => x.msgId === key.id)!.reactions.map((r) => r.icon), ["❤️"]);

    fake.receiveRevoke({ from: LAN, target: key });
    assert.ok(readThread(db(), { threadId: LAN, threadType: "user", limit: 10 }).find((x) => x.msgId === key.id)!.recalledAt);
  });

  it("media: tải + lưu ngay theo sha256; file đã hết hạn thì đóng 'expired'", async () => {
    const bytes = new TextEncoder().encode("%PDF-1.4 nội dung thử");
    const m = fake.receiveMedia({ from: LAN, kind: "document", bytes, mime: "application/pdf", fileName: "bao-cao.pdf" });
    const id = (m.key as { id: string }).id;
    const att = await waitFor(() => {
      const a = db().prepare("SELECT id FROM attachments WHERE msg_id = ?").get(id) as { id: number } | undefined;
      const row = a ? getAttachment(db(), a.id) : null;
      return row?.status === "done" ? row : null;
    }, "media tải xong");
    const sha = crypto.createHash("sha256").update(bytes).digest("hex");
    assert.equal(att.sha256, sha);
    assert.ok(fs.existsSync(path.join(ctx().paths.mediaDir, String(att.local_path))));

    const gone = fake.receiveMedia({ from: LAN, kind: "image", bytes: new Uint8Array([1, 2, 3]), mime: "image/jpeg" });
    fake.media.delete((gone.key as { id: string }).id);
    await waitFor(() => {
      const a = db().prepare("SELECT status FROM attachments WHERE msg_id = ?").get((gone.key as { id: string }).id) as { status: string } | undefined;
      return a?.status === "expired";
    }, "media hết hạn");
  });

  it("Chỉ đọc: tin không bao giờ tới WhatsApp", async () => {
    const r = enqueueSingle({ db: db(), env, readOnly: true, lang: "en" }, { threadId: LAN, text: "không được gửi", when: "now", createdBy: "dashboard" });
    assert.equal(r.ok, false);
    assert.equal(fake.sent.filter((s) => s.op === "text").length, 0);
  });

  it("mở gửi: tin lẻ tới hội thoại đã có đi qua hàng đợi, tin mình gửi vào kho", async () => {
    manager.setReadOnly(ctx().account.id, false);
    const r = enqueueSingle({ db: db(), env, readOnly: false, lang: "en" }, { threadId: LAN, text: "Em nhận rồi ạ", when: "now", createdBy: "dashboard" });
    assert.ok(r.ok);
    const item = await waitFor(() => {
      const i = getOutboxItem(db(), r.ids[0]!);
      return i?.status === "sent" ? i : null;
    }, "tin gửi xong");
    const sent = fake.sent.find((s) => s.op === "text");
    assert.ok(sent && sent.op === "text");
    assert.equal(sent.input.jid, LAN);
    assert.equal(sent.input.text, "Em nhận rồi ạ");
    assert.ok(readThread(db(), { threadId: LAN, threadType: "user", limit: 50 }).some((m) => m.msgId === item.sentMsgId && m.isSelf));
  });

  it("cổng gửi: người lạ (không có hội thoại, không trong danh bạ) bị từ chối, không gọi WhatsApp", async () => {
    fake.receiveText({ from: STRANGER, text: "chào" });
    db().prepare("DELETE FROM messages WHERE thread_id = ?").run(STRANGER);
    const before = fake.sent.length;
    const r = enqueueSingle({ db: db(), env, readOnly: false, lang: "en" }, { threadId: STRANGER, text: "Xin chào", when: "now", createdBy: "dashboard" });
    assert.ok(r.ok);
    const item = await waitFor(() => {
      const i = getOutboxItem(db(), r.ids[0]!);
      return i?.status === "failed" ? i : null;
    }, "tin bị từ chối");
    assert.match(item.error ?? "", /only send to conversations already in the archive/);
    assert.equal(fake.sent.length, before);
    assert.equal(getKillSwitch(db()).killed, false);
  });

  it("lỗi gửi đầu tiên bật kill switch; kill switch giữ mọi tin lại", async () => {
    fake.failNextSend(new Error("rate-overlimit"));
    const r = enqueueSingle({ db: db(), env, readOnly: false, lang: "en" }, { threadId: LAN, text: "tin sẽ hỏng", when: "now", createdBy: "dashboard" });
    assert.ok(r.ok);
    await waitFor(() => getOutboxItem(db(), r.ids[0]!)?.status === "failed", "tin hỏng");
    assert.equal(getKillSwitch(db()).killed, true);
    const held = enqueueSingle({ db: db(), env, readOnly: false, lang: "en" }, { threadId: LAN, text: "tin bị giữ", when: "now", createdBy: "dashboard" });
    assert.ok(held.ok);
    await new Promise((res) => setTimeout(res, 1500));
    assert.equal(getOutboxItem(db(), held.ids[0]!)?.status, "approved");
    setKillSwitch(db(), false, null);
    await waitFor(() => getOutboxItem(db(), held.ids[0]!)?.status === "sent", "tin đi sau khi mở khóa");
  });

  it("nhóm: thông báo nhóm dựng câu theo danh bạ, nhắc tên đổi sang tên", async () => {
    fake.emit({ type: "groups", groups: [{ id: GROUP, subject: "Nhóm thử", participants: [{ id: SELF }, { id: LAN }] }] });
    fake.emit({
      type: "messages",
      upsertType: "notify",
      messages: [{ key: { remoteJid: GROUP, fromMe: false, id: "STUB1", participant: LAN }, messageTimestamp: fake.nextTimestamp(), messageStubType: 27, messageStubParameters: [SELF] }],
    });
    fake.receiveText({ from: LAN, group: GROUP, text: `@${SELF.split("@")[0]} xem giúp`, mentions: [SELF] });
    const msgs = await waitFor(() => {
      const m = readThread(db(), { threadId: GROUP, threadType: "group", limit: 10, lang: "vi" });
      return m.length >= 2 ? m : null;
    }, "tin nhóm");
    const notice = msgs.find((m) => m.msgType === "group_event")!;
    assert.equal(notice.text, "Lan (danh bạ) đã thêm Bạn");
    const mention = msgs.find((m) => m.msgType === "text")!;
    assert.ok(mention.text.startsWith("@Tôi") || mention.text.startsWith("@84900000001"));
    assert.ok(mention.textStyles.some((s) => s.mention));
  });

  it("nhiều số: liên kết số thứ hai (Chỉ đọc) rồi đổi lại số cũ - mỗi lúc một phiên, dữ liệu số cũ còn nguyên", async () => {
    const SECOND = "84900000002@s.whatsapp.net";
    const first = fake;
    const threadsBefore = listThreads(db(), { limit: 50 }).length;
    connector.nextLinkJid = SECOND;
    manager.startLink();
    await waitFor(() => manager.status().qrImageBase64, "mã QR số thứ hai");
    connector.completeLink();
    await waitFor(() => manager.status().state === "running" && ctx().account.id === "84900000002", "số thứ hai chạy");
    assert.equal(first.isOpen(), false, "phiên số cũ đã đóng");
    const second = connector.current!;
    assert.equal(second.selfJid, SECOND);
    const accounts = manager.accounts();
    assert.deepEqual(accounts.map((a) => [a.id, a.readOnly]).sort(), [["84900000001", false], ["84900000002", true]]);
    assert.equal(listThreads(db(), { limit: 50 }).length, 0, "số mới: kho riêng, trống");

    await manager.switchTo("84900000001");
    await waitFor(() => manager.status().state === "running" && ctx().account.id === "84900000001", "số cũ chạy lại");
    assert.equal(second.isOpen(), false);
    fake = connector.current!;
    assert.equal(fake.selfJid, SELF, "mở bằng khóa đã lưu của số cũ");
    assert.equal(listThreads(db(), { limit: 50 }).length, threadsBefore);
  });

  it("WhatsApp hủy liên kết (401): dừng, xóa khóa, báo cần liên kết lại", async () => {
    fake.disconnect({ code: 401, reason: "logged out", loggedOut: true });
    await waitFor(() => manager.status().state === "logged_out", "trạng thái logged_out");
    assert.equal(fs.existsSync(ctx().paths.credentialsFile), false);
    assert.match(manager.status().lastError ?? "", /unlinked this device/);
  });
});
