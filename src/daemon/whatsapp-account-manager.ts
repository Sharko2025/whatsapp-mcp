import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { Logger } from "pino";
import { toAccountSummary, withLoginIdentity } from "../accounts/account-summary-and-identity.js";
import {
  activeAccount,
  findAccount,
  replaceAccount,
  setAccountReadOnly,
  setActiveAccountId,
  upsertAccountByUid,
  writeAccountRegistry,
  type AccountRecord,
  type AccountRegistry,
} from "../accounts/account-registry.js";
import { accountPaths, type AccountPaths } from "../config/account-paths.js";
import type { AppEnv } from "../config/env-schema.js";
import type { AccountSummary, SessionStatus } from "../dashboard/dashboard-api-contract.js";
import { removeAuthFile } from "../whatsapp/encrypted-auth-store.js";
import { jidUser } from "../whatsapp/jid.js";
import type { LinkedDevice } from "../whatsapp/whatsapp-port.js";
import { LoginCooldown } from "./login-cooldown.js";
import { WhatsAppLinkFlow } from "./whatsapp-link-flow.js";
import { WhatsAppSessionManager, type SessionIdentity, type SessionIo } from "./whatsapp-session-manager.js";
import { sessionT } from "../i18n/server-text.js";

/** Số không có trong danh sách; `message` là bản BACKEND_TEXT_LANG, dashboard dịch theo `accountId` */
export class UnknownAccountError extends Error {
  constructor(readonly accountId: string) {
    super(sessionT().t("unknownAccount", { id: accountId }));
  }
}

export type ActiveAccountContext = { account: AccountRecord; paths: AccountPaths; db: DatabaseSync };

type Deps = {
  env: AppEnv;
  dataDir: string;
  keyHex: string;
  log: Logger;
  registry: AccountRegistry;
  /** Mở DB một số cho daemon (kèm dọn dẹp lần chạy trước) */
  openDb: (databaseFile: string, accountId: string) => DatabaseSync;
  io: SessionIo;
  now?: () => number;
};

/**
 * Các số WhatsApp của daemon. Mỗi lúc chỉ MỘT số chạy (một listener):
 * - Đổi số: dừng số đang chạy (GIỮ khóa), số kia có khóa thì mở luôn.
 * - Liên kết mới: dừng số đang chạy rồi mới tạo mã; liên kết số nào thì dùng số đó - số đã có thì nối tiếp dữ liệu
 *   cũ, chưa có thì thêm số mới (Chỉ đọc).
 * - Mỗi lần mở phiên / liên kết cách nhau tối thiểu WHATSAPP_LOGIN_COOLDOWN_SECONDS.
 * DB mỗi số mở một lần rồi giữ tới khi tắt daemon: request đang dở không bao giờ gặp DB đã đóng.
 */
export class WhatsAppAccountManager {
  private registry: AccountRegistry;
  private readonly dbs = new Map<string, DatabaseSync>();
  private readonly sessions = new Map<string, WhatsAppSessionManager>();
  private readonly link: WhatsAppLinkFlow;
  private readonly now: () => number;
  private readonly cooldown: LoginCooldown;

  constructor(private readonly d: Deps) {
    this.registry = d.registry;
    this.now = d.now ?? Date.now;
    this.link = new WhatsAppLinkFlow(d.io.connector);
    this.cooldown = new LoginCooldown(d.env.WHATSAPP_LOGIN_COOLDOWN_SECONDS * 1000, this.now);
  }

  /** Khởi động daemon: số đang dùng có khóa thì mở luôn */
  async boot(): Promise<void> {
    const ctx = this.active();
    if (!ctx || !fs.existsSync(ctx.paths.credentialsFile)) return;
    this.cooldown.markLogin();
    await this.session(ctx.account.id).start();
  }

  active(): ActiveAccountContext | null {
    const account = activeAccount(this.registry);
    if (!account) return null;
    return { account, paths: accountPaths(this.d.dataDir, account.id), db: this.db(account.id) };
  }

  accounts(): AccountSummary[] {
    return this.registry.accounts.map((a) => this.summary(a));
  }

  status(): SessionStatus {
    const ctx = this.active();
    const link = this.link.snapshot();
    const nick = ctx ? this.session(ctx.account.id).status() : null;
    return {
      state: link.pending ? "qr_pending" : link.error && !nick?.lastError ? "error" : (nick?.state ?? "logged_out"),
      account: ctx ? this.summary(ctx.account) : null,
      selfUid: nick?.selfUid ?? null,
      displayName: nick?.displayName ?? null,
      listenerConnected: nick?.listenerConnected ?? false,
      listenerRetryAt: nick?.listenerRetryAt ?? null,
      listenerCloseCode: nick?.listenerCloseCode ?? null,
      listenerCloseReason: nick?.listenerCloseReason ?? null,
      qrImageBase64: link.imageBase64,
      pairingCode: link.pairingCode,
      qrStatus: link.status,
      lastError: link.error ?? nick?.lastError ?? null,
      lastHeartbeatAt: nick?.lastHeartbeatAt ?? null,
    };
  }

  /** Dừng số đang chạy rồi bắt đầu liên kết (không chờ). `phone` = dùng mã ghép thay QR. Mã lấy qua `status()`. */
  startLink(phone?: string): void {
    this.cooldown.assertAllowed();
    this.activeSession()?.stop();
    const authFile = path.join(this.d.dataDir, "linking", `${crypto.randomUUID()}.db`);
    fs.mkdirSync(path.dirname(authFile), { recursive: true });
    this.link.start({ authFile, keyHex: this.d.keyHex, phone: phone?.replace(/\D/g, "") || undefined }, async (device, file) => this.adoptLink(device, file));
  }

  /** Mở lại số đang dùng bằng khóa đã lưu */
  async startActive(): Promise<void> {
    const ctx = this.active();
    if (!ctx) return;
    const s = this.session(ctx.account.id);
    if (s.isBusy() || !s.hasCredentials()) return;
    this.guardLogin();
    this.link.cancel();
    await s.start();
  }

  /** Dừng số đang dùng (giữ khóa); cũng là nút Hủy khi đang chờ liên kết */
  stopActive(): void {
    this.link.cancel();
    this.activeSession()?.stop();
  }

  reconnectActive(): boolean {
    return this.activeSession()?.reconnectNow() ?? false;
  }

  async logoutActive(): Promise<void> {
    this.link.cancel();
    await this.activeSession()?.logout();
  }

  /** Đổi sang số khác. Có khóa thì mở luôn (tính là một lần mở phiên). */
  async switchTo(id: string): Promise<void> {
    const target = findAccount(this.registry, id);
    if (!target) throw new UnknownAccountError(id);
    if (id === this.registry.activeAccountId) return;
    const canLogin = fs.existsSync(accountPaths(this.d.dataDir, id).credentialsFile);
    if (canLogin) this.guardLogin();
    this.link.cancel();
    this.activeSession()?.stop();
    this.saveRegistry(setActiveAccountId(this.registry, id));
    this.d.log.info({ account: id }, "Đã chuyển số");
    if (canLogin) await this.session(id).start();
  }

  /** Số ở chế độ Chỉ đọc. Số không có trong danh sách: coi như chỉ đọc (không bao giờ mở nhầm) */
  isReadOnly(id: string): boolean {
    return findAccount(this.registry, id)?.readOnly ?? true;
  }

  setReadOnly(id: string, readOnly: boolean): void {
    if (!findAccount(this.registry, id)) throw new UnknownAccountError(id);
    this.saveRegistry(setAccountReadOnly(this.registry, id, readOnly));
    this.d.log.info({ account: id, readOnly }, readOnly ? "Số chuyển sang Chỉ đọc" : "Số được mở gửi tin");
  }

  shutdown(): void {
    this.link.cancel();
    for (const s of this.sessions.values()) s.stop();
    for (const db of this.dbs.values()) db.close();
    this.dbs.clear();
  }

  /**
   * Liên kết xong: biết là số nào. Chuyển file khóa vào thư mục của số đó rồi mở phiên bằng khóa đó - lần nối này nhận
   * lịch sử điện thoại gửi (một lần duy nhất), listener đã gắn sẵn.
   */
  private async adoptLink(device: LinkedDevice, linkFile: string): Promise<void> {
    this.cooldown.markLogin();
    const uid = jidUser(device.selfJid);
    const { registry, account, isNew } = upsertAccountByUid(this.registry, uid, new Date(this.now()).toISOString());
    this.saveRegistry(setActiveAccountId(registry, account.id));
    const paths = accountPaths(this.d.dataDir, account.id);
    fs.mkdirSync(paths.root, { recursive: true });
    removeAuthFile(paths.credentialsFile);
    for (const suffix of ["", "-wal", "-shm"]) if (fs.existsSync(linkFile + suffix)) fs.renameSync(linkFile + suffix, paths.credentialsFile + suffix);
    this.d.log.info({ account: account.id, isNew }, isNew ? "Đã liên kết số mới" : "Liên kết lại số đã có");
    const s = this.session(account.id);
    s.stop();
    await s.start();
  }

  private guardLogin(): void {
    this.cooldown.assertAllowed();
    this.cooldown.markLogin();
  }

  private activeSession(): WhatsAppSessionManager | null {
    const id = this.registry.activeAccountId;
    return id ? this.session(id) : null;
  }

  private db(id: string): DatabaseSync {
    let db = this.dbs.get(id);
    if (!db) {
      db = this.d.openDb(accountPaths(this.d.dataDir, id).databaseFile, id);
      this.dbs.set(id, db);
    }
    return db;
  }

  private session(id: string): WhatsAppSessionManager {
    let s = this.sessions.get(id);
    if (!s) {
      s = new WhatsAppSessionManager({
        db: this.db(id),
        env: this.d.env,
        paths: accountPaths(this.d.dataDir, id),
        keyHex: this.d.keyHex,
        log: this.d.log.child({ account: id }),
        io: this.d.io,
        onIdentity: (who) => this.noteIdentity(id, who),
        isReadOnly: () => this.isReadOnly(id),
      });
      this.sessions.set(id, s);
    }
    return s;
  }

  private noteIdentity(id: string, who: SessionIdentity): void {
    const current = findAccount(this.registry, id);
    if (!current) return;
    if (current.uid && current.uid !== who.uid) {
      this.d.log.warn({ account: id, expected: current.uid, got: who.uid }, "Khóa của số này mở ra số khác");
    }
    this.saveRegistry(replaceAccount(this.registry, withLoginIdentity(current, who, new Date(this.now()).toISOString())));
  }

  private summary(a: AccountRecord): AccountSummary {
    return toAccountSummary(a, this.d.dataDir, this.registry.activeAccountId);
  }

  private saveRegistry(next: AccountRegistry): void {
    writeAccountRegistry(this.d.dataDir, next);
    this.registry = next;
  }
}
