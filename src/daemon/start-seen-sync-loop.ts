import type { DatabaseSync } from "node:sqlite";
import type { Logger } from "pino";
import type { WhatsAppConnection } from "../whatsapp/whatsapp-port.js";
import {
  dropSeenRequests,
  finishSeenRequest,
  messagesToReportSeen,
  nextSeenRequest,
  type SeenMessage,
  type SeenRequest,
} from "../storage/seen-sync-store.js";
import { isSeenSyncEnabled, isAccountSeenStatusRequested, saveAccountSeenStatus } from "../storage/seen-sync-setting-store.js";
import { getKillSwitch } from "../storage/send-control-store.js";

/**
 * Báo "đã đọc" về WhatsApp cho hội thoại vừa đọc trên dashboard, để số chưa đọc trên điện thoại mất theo. Chạy trừ khi
 * số tắt "Đồng bộ đã đọc sang điện thoại" (bật mặc định). WhatsApp tự tôn trọng cài đặt "Thông báo đã xem" của tài khoản:
 * cài đặt đó tắt thì người gửi không thấy dấu xanh (luật mang từ zalo-mcp - đã kiểm trên WhatsApp thật
 * bằng `pnpm live:loopback:manual`: A tắt thì B không thấy dấu xanh). Mỗi giây tối đa một hội thoại, để "Đánh dấu tất cả đã đọc" không dồn dập.
 * Số Chỉ đọc hoặc đã tắt thì bỏ yêu cầu; khóa khẩn cấp hay listener đang rớt thì để chờ. WhatsApp báo lỗi thì bỏ yêu
 * cầu đó, không thử lại ngay (lần đọc sau báo luôn phần còn thiếu) và không bật khóa khẩn cấp: không phải gửi tin.
 * Vòng này cũng đọc (chỉ đọc) cài đặt "Thông báo đã xem" của tài khoản khi dashboard nhờ, để cảnh báo người dùng.
 */
const INTERVAL_MS = 1_000;
/** Lệnh treo thì bỏ, không treo cả vòng */
const CALL_TIMEOUT_MS = 20_000;

export type ReportSeenFn = (req: SeenRequest, messages: SeenMessage[]) => Promise<void>;
/** Tài khoản đang bật "Thông báo đã xem" không; null = WhatsApp không trả lời rõ */
export type ReadSeenStatusFn = () => Promise<boolean | null>;
export type SeenSyncDeps = {
  db: DatabaseSync;
  log: Logger;
  isReadOnly: () => boolean;
  isListenerConnected: () => boolean;
};

export class SeenSync {
  private running = false;

  constructor(private readonly d: SeenSyncDeps & { report: ReportSeenFn; readStatus: ReadSeenStatusFn }) {}

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const { db, log } = this.d;
      await this.checkStatus();
      const req = nextSeenRequest(db);
      if (!req) return;
      if (!isSeenSyncEnabled(db) || this.d.isReadOnly()) return dropSeenRequests(db);
      if (getKillSwitch(db).killed || !this.d.isListenerConnected()) return;
      const messages = messagesToReportSeen(db, req);
      if (messages.length === 0) return finishSeenRequest(db, req, null);
      try {
        await this.d.report(req, messages);
        finishSeenRequest(db, req, messages[0]!.sentAt);
        log.info({ threadId: req.threadId, messages: messages.length }, "Đã báo đã đọc về WhatsApp");
      } catch (err) {
        finishSeenRequest(db, req, null);
        log.warn({ threadId: req.threadId, err }, "WhatsApp không nhận báo đã đọc");
      }
    } finally {
      this.running = false;
    }
  }

  private async checkStatus(): Promise<void> {
    const { db, log } = this.d;
    if (!isAccountSeenStatusRequested(db) || !this.d.isListenerConnected()) return;
    const shown = await this.d.readStatus().catch((err: unknown) => {
      log.warn({ err }, "Không đọc được cài đặt Thông báo đã xem của tài khoản");
      return null;
    });
    saveAccountSeenStatus(db, { shown, checkedAt: new Date().toISOString() });
  }
}

function withTimeout<T>(call: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("WhatsApp không trả lời")), CALL_TIMEOUT_MS);
  });
  return Promise.race([call, late]).finally(() => clearTimeout(timer));
}

export function startSeenSyncLoop(d: SeenSyncDeps & { conn: WhatsAppConnection }): () => void {
  const log = d.log.child({ part: "seen" });
  const sync = new SeenSync({
    ...d,
    log,
    report: async (_req, messages) => {
      await withTimeout(d.conn.readMessages(messages.map((m) => m.key)));
    },
    readStatus: async () => withTimeout(d.conn.readReceiptsEnabled()),
  });
  const timer = setInterval(() => void sync.tick().catch((err: unknown) => log.error({ err }, "Vòng báo đã xem gặp lỗi")), INTERVAL_MS);
  return () => clearInterval(timer);
}
