import type { Logger } from "pino";
import type { AppEnv } from "../config/env-schema.js";
import { BaileysConnector } from "../whatsapp/baileys-connection.js";
import { FakeWhatsAppConnector } from "../whatsapp/fake-whatsapp.js";
import { startArchiveDaemon } from "./start-archive-daemon.js";
import type { SessionIo } from "./whatsapp-session-manager.js";

/**
 * Nối daemon với WhatsApp thật (Baileys) - hoặc WhatsApp GIẢ khi WHATSAPP_FAKE=true (dev, demo, chụp màn hình dashboard;
 * bản giả tự liên kết ngay khi bấm Liên kết).
 * Baileys cần tin gốc khi người nhận báo không giải mã được để gửi lại: lấy từ kho của số đang chạy (chưa nối thì thôi).
 */
export function createWhatsAppSessionIo(env: AppEnv, log: Logger): SessionIo {
  const connector = env.WHATSAPP_FAKE
    ? new FakeWhatsAppConnector({ autoLink: true })
    : new BaileysConnector({
        log: log.child({ part: "whatsapp" }),
        reconnectBaseMs: env.RECONNECT_BASE_DELAY_SECONDS * 1000,
        reconnectMaxMs: env.RECONNECT_MAX_DELAY_SECONDS * 1000,
        baileysLogLevel: env.BAILEYS_LOG_LEVEL,
      });
  return { connector, startArchiveDaemon };
}
