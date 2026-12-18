import type { Logger } from "pino";
import type { AppEnv } from "../config/env-schema.js";
import { BaileysConnector } from "../whatsapp/baileys-connection.js";
import { sendFakeDemoHistory } from "../whatsapp/fake-demo-history.js";
import { FakeWhatsAppConnector } from "../whatsapp/fake-whatsapp.js";
import { startArchiveDaemon } from "./start-archive-daemon.js";
import type { SessionIo } from "./whatsapp-session-manager.js";

/**
 * Nối daemon với WhatsApp thật (Baileys) - hoặc WhatsApp GIẢ khi WHATSAPP_FAKE=true (dev, demo, chụp màn hình dashboard;
 * bản giả tự liên kết ngay khi bấm Liên kết).
 * Baileys cần tin gốc khi người nhận báo không giải mã được để gửi lại: lấy từ kho của số đang chạy (chưa nối thì thôi).
 */
export function createWhatsAppSessionIo(env: AppEnv, log: Logger): SessionIo {
  return {
    connector: env.WHATSAPP_FAKE ? fakeConnector() : realConnector(env, log),
    startArchiveDaemon,
  };
}

/** WhatsApp giả: liên kết xong ngay; mỗi lần nối gửi vài hội thoại mẫu (mã tin cố định, không trùng) */
function fakeConnector(): FakeWhatsAppConnector {
  const connector = new FakeWhatsAppConnector({ autoLink: true });
  connector.onConnected = (conn) =>
    queueMicrotask(() => sendFakeDemoHistory(conn));
  return connector;
}

function realConnector(env: AppEnv, log: Logger): BaileysConnector {
  return new BaileysConnector({
    log: log.child({ part: "whatsapp" }),
    reconnectBaseMs: env.RECONNECT_BASE_DELAY_SECONDS * 1000,
    reconnectMaxMs: env.RECONNECT_MAX_DELAY_SECONDS * 1000,
    baileysLogLevel: env.BAILEYS_LOG_LEVEL,
  });
}
