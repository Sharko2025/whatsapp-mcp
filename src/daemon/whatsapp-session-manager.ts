import fs from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import type { Logger } from "pino";
import type { AccountPaths } from "../config/account-paths.js";
import type { AppEnv } from "../config/env-schema.js";
import type { SessionState } from "../dashboard/dashboard-api-contract.js";
import { recordConnectionEvent } from "../storage/connection-event-store.js";
import { MY_DOCUMENTS_META_KEY } from "../storage/my-documents-deletion-store.js";
import { recordNewSessionBackfill } from "../storage/backfill-run-store.js";
import { getMeta, setMeta } from "../storage/thread-directory-store.js";
import { removeAuthFile } from "../whatsapp/encrypted-auth-store.js";
import { jidUser } from "../whatsapp/jid.js";
import { rawMessageOf } from "../whatsapp/outbox-whatsapp-content.js";
import { WhatsAppLoggedOutError, type WhatsAppConnection, type WhatsAppConnector } from "../whatsapp/whatsapp-port.js";
import { startArchiveDaemon, type ArchiveHandle, type DaemonDeps } from "./start-archive-daemon.js";
import { sessionT } from "../i18n/server-text.js";

/** Phần chạm WhatsApp thật - tiêm được để test vòng đời phiên không cần mạng */
export type SessionIo = {
  connector: WhatsAppConnector;
  startArchiveDaemon: (d: DaemonDeps) => ArchiveHandle;
};

/** Số là ai, biết lúc mở phiên - để danh sách nick hiện đúng tên */
export type SessionIdentity = { uid: string; displayName: string | null; avatarUrl: string | null };

/** Trạng thái phiên của MỘT số (phần liên kết do WhatsAppAccountManager lo) */
export type NickSessionStatus = {
  state: Exclude<SessionState, "qr_pending">;
  selfUid: string | null;
  displayName: string | null;
  listenerConnected: boolean;
  listenerRetryAt: string | null;
  listenerCloseCode: number | null;
  listenerCloseReason: string | null;
  lastError: string | null;
  lastHeartbeatAt: string | null;
};

/**
 * Phiên WhatsApp của MỘT số: mở bằng khóa đã lưu, hoặc nhận phiên vừa liên kết (`attach`); chạy / dừng khối lưu trữ;
 * hủy liên kết. Trạng thái ghi vào `meta` của DB số đó để tiến trình MCP biết daemon có đang gửi được không.
 *
 * MỖI lần mở mang một số thế hệ (`gen`); Dừng / Đăng xuất tăng số này. Lần mở nào xong mà số đã đổi thì bị bỏ (đóng
 * kết nối vừa mở) - nếu không, bấm Dừng đúng lúc đang mở sẽ bị nuốt, và Dừng rồi Chạy liên tiếp có thể đẻ ra HAI
 * listener cho một số.
 */
export class WhatsAppSessionManager {
  private state: NickSessionStatus["state"] = "logged_out";
  private archive: ArchiveHandle | null = null;
  private conn: WhatsAppConnection | null = null;
  private lastError: string | null = null;
  private displayName: string | null = null;
  private gen = 0;
  private retries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly d: {
      db: DatabaseSync;
      env: AppEnv;
      paths: AccountPaths;
      keyHex: string;
      log: Logger;
      io: SessionIo;
      onIdentity?: (who: SessionIdentity) => void;
      isReadOnly: () => boolean;
    },
  ) {
    this.setState(this.hasCredentials() ? "stopped" : "logged_out");
  }

  hasCredentials(): boolean {
    return fs.existsSync(this.d.paths.credentialsFile);
  }

  status(): NickSessionStatus {
    const retry = this.archive?.listenerRetry() ?? null;
    return {
      state: this.state,
      selfUid: getMeta(this.d.db, "self_uid"),
      displayName: this.displayName ?? getMeta(this.d.db, "self_display_name"),
      listenerConnected: this.archive?.isListenerConnected() ?? false,
      listenerRetryAt: retry?.retryAt ?? null,
      listenerCloseCode: retry?.closeCode ?? null,
      listenerCloseReason: retry?.closeReason ?? null,
      lastError: this.lastError,
      lastHeartbeatAt: getMeta(this.d.db, "listener_heartbeat_at"),
    };
  }

  isBusy(): boolean {
    return this.state === "running" || this.state === "logging_in";
  }

  /** Mở bằng khóa đã lưu rồi chạy khối lưu trữ */
  async start(): Promise<void> {
    if (this.isBusy()) return;
    if (!this.hasCredentials()) return this.setState("logged_out");
    const my = ++this.gen;
    this.lastError = null;
    this.retries = 0;
    this.setState("logging_in");
    await this.connectWithStoredAuth(my);
  }

  /**
   * Lỗi mạng (vừa bật máy, mạng chưa sẵn) thì tự thử lại, giãn dần. WhatsApp báo đã hủy liên kết (401) thì xóa khóa
   * cũ và báo cần liên kết lại - khóa đó không bao giờ dùng lại được.
   */
  private async connectWithStoredAuth(my: number): Promise<void> {
    try {
      const conn = await this.d.io.connector.connect({
        authFile: this.d.paths.credentialsFile,
        keyHex: this.d.keyHex,
        getMessage: (key) => rawMessageOf(this.d.db, key.id) ?? undefined,
      });
      if (my !== this.gen) return conn.close();
      await this.onConnected(conn, my);
    } catch (err) {
      if (my !== this.gen) return;
      if (err instanceof WhatsAppLoggedOutError) return this.loggedOutByWhatsApp(err.message);
      const { RECONNECT_BASE_DELAY_SECONDS: base, RECONNECT_MAX_DELAY_SECONDS: max } = this.d.env;
      const delayMs = Math.min(base * 2 ** this.retries++, max) * 1000;
      const message = err instanceof Error ? err.message : String(err);
      // Câu giữ trong bộ nhớ (BACKEND_TEXT_LANG); route /api/session dịch sang ngôn ngữ người đọc (stored-text.ts)
      this.lastError = sessionT().t("connectRetry", { seconds: Math.round(delayMs / 1000), detail: message });
      this.d.log.warn({ err, delayMs }, "Mở phiên WhatsApp lỗi - tự thử lại");
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        if (my === this.gen) void this.connectWithStoredAuth(my);
      }, delayMs);
    }
  }

  /** Nhận phiên vừa liên kết (đã chắc là số này) rồi chạy khối lưu trữ */
  async attach(conn: WhatsAppConnection): Promise<void> {
    this.stop();
    // Liên kết lại sau một quãng: lịch sử chỉ gồm những gì điện thoại chọn gửi - ghi để khoảng không nghe báo "có thể thiếu"
    if (getMeta(this.d.db, "listener_heartbeat_at")) recordNewSessionBackfill(this.d.db, new Date().toISOString());
    const my = ++this.gen;
    this.lastError = null;
    this.setState("logging_in");
    try {
      await this.onConnected(conn, my);
    } catch (err) {
      this.fail(err, "Đã liên kết nhưng không khởi động được khối lưu trữ", (detail) => sessionT().t("archiveStartFailed", { detail }), my);
    }
  }

  reconnectNow(): boolean {
    return this.archive?.reconnectListenerNow() ?? false;
  }

  /** Dừng listener + các khối, GIỮ khóa để chạy lại sau. Hủy luôn lần mở đang dở. */
  stop(): void {
    this.gen++;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.archive?.stop();
    this.archive = null;
    this.conn?.close();
    this.conn = null;
    this.setState(this.hasCredentials() ? "stopped" : "logged_out");
  }

  /** Hủy liên kết thiết bị trên WhatsApp + XÓA khóa: lần sau phải liên kết lại. Tin đã lưu trong kho giữ nguyên. */
  async logout(): Promise<void> {
    const conn = this.conn;
    this.conn = null;
    this.stop();
    await conn?.logout().catch((err: unknown) => this.d.log.warn({ err }, "WhatsApp không nhận lệnh hủy liên kết - vẫn xóa khóa trên máy"));
    removeAuthFile(this.d.paths.credentialsFile);
    this.lastError = null;
    this.setState("logged_out");
  }

  private loggedOutByWhatsApp(reason: string): void {
    this.gen++;
    this.archive?.stop();
    this.archive = null;
    this.conn?.close();
    this.conn = null;
    removeAuthFile(this.d.paths.credentialsFile);
    recordConnectionEvent(this.d.db, "logged_out", { detail: reason });
    this.lastError = sessionT().t("unlinkedByWhatsApp");
    this.d.log.warn(reason);
    this.setState("logged_out");
  }

  private async onConnected(conn: WhatsAppConnection, my: number): Promise<void> {
    if (my !== this.gen) return conn.close();
    this.conn = conn;
    const self = conn.selfJid;
    this.displayName = conn.selfName?.trim() || null;
    setMeta(this.d.db, "self_uid", self);
    if (conn.selfLid) setMeta(this.d.db, "self_lid", conn.selfLid);
    if (this.displayName) setMeta(this.d.db, "self_display_name", this.displayName);
    setMeta(this.d.db, MY_DOCUMENTS_META_KEY, self);
    recordConnectionEvent(this.d.db, "login", { detail: self });
    this.d.log.info({ self, displayName: this.displayName }, "Đã mở phiên WhatsApp");
    this.d.onIdentity?.({ uid: jidUser(self), displayName: this.displayName, avatarUrl: null });

    const handle = this.d.io.startArchiveDaemon({
      conn,
      db: this.d.db,
      env: this.d.env,
      paths: this.d.paths,
      log: this.d.log,
      isReadOnly: this.d.isReadOnly,
      onLoggedOut: () => {
        if (this.archive === handle) this.loggedOutByWhatsApp(sessionT().t("unlinked401"));
      },
    });
    this.archive = handle;
    this.lastError = null;
    this.setState("running");
  }

  /** `context`: dòng nhật ký (tiếng Việt, cho người vận hành); `text`: câu lỗi hiện trên dashboard, nhận chi tiết lỗi */
  private fail(err: unknown, context: string, text: (detail: string) => string, my: number): void {
    if (my !== this.gen) return;
    this.lastError = text(err instanceof Error ? err.message : String(err));
    this.d.log.error({ err }, context);
    this.setState("error");
  }

  private setState(state: NickSessionStatus["state"]): void {
    this.state = state;
    setMeta(this.d.db, "daemon_session_state", state);
  }
}

export { startArchiveDaemon };
