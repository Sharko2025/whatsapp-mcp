import type { DatabaseSync } from "node:sqlite";
import type { Logger } from "pino";
import type { AccountPaths } from "../config/account-paths.js";
import type { AppEnv } from "../config/env-schema.js";
import { MediaDownloadWorker } from "../media/media-download-worker.js";
import { recordSuspendGap } from "../storage/connection-event-store.js";
import { HEARTBEAT_STALE_MS } from "../storage/daemon-liveness.js";
import { setMeta } from "../storage/thread-directory-store.js";
import { startArchiveListener } from "../whatsapp/archive-listener.js";
import type { WhatsAppConnection } from "../whatsapp/whatsapp-port.js";
import { startDirectoryLookupLoop } from "./directory-lookup-loop.js";
import { startOutboxSender } from "./start-outbox-sender.js";
import { startPhoneLookupLoop } from "./start-phone-lookup-loop.js";
import { startRecallAndReactionLoops } from "./start-recall-and-reaction-loops.js";
import { startSeenSyncLoop } from "./start-seen-sync-loop.js";

export type DaemonDeps = {
  conn: WhatsAppConnection;
  db: DatabaseSync;
  env: AppEnv;
  paths: AccountPaths;
  log: Logger;
  /** WhatsApp hủy liên kết thiết bị (401) - caller xóa khóa, báo cần liên kết lại */
  onLoggedOut: () => void;
  /** Số ở chế độ Chỉ đọc: vòng gửi không gửi gì */
  isReadOnly: () => boolean;
};

export type ArchiveHandle = {
  stop: () => void;
  isListenerConnected: () => boolean;
  listenerRetry: () => { retryAt: string | null; closeCode: number | null; closeReason: string | null };
  reconnectListenerNow: () => boolean;
};

const HEARTBEAT_MS = 60_000;

/**
 * Ghép mọi khối chạy khi ĐÃ mở phiên WhatsApp: listener ghi kho, tải media NGAY, hỏi danh bạ còn thiếu, vòng gửi (nơi
 * duy nhất gọi WhatsApp để gửi), xóa với mọi người + cảm xúc, báo đã đọc, tra số (trần rất thấp). Trả hàm dừng sạch.
 * Kết nối (`conn`) do người gọi giữ và đóng.
 */
export function startArchiveDaemon(d: DaemonDeps): ArchiveHandle {
  const { conn, db, env, log } = d;
  const stops: Array<() => void> = [];
  const every = (ms: number, fn: () => unknown) => {
    const t = setInterval(fn, ms);
    stops.push(() => clearInterval(t));
  };

  const listener = startArchiveListener({ conn, db, journalDir: d.paths.journalDir, mediaDir: d.paths.mediaDir, log: log.child({ part: "listener" }), onLoggedOut: d.onLoggedOut });
  stops.push(listener.stop);

  // Heartbeat: lần khởi động sau biết tiến trình chết lúc nào; MCP biết daemon còn sống để gửi.
  // Hai nhịp cách quá xa (theo giờ máy) là máy vừa ngủ dậy: ghi khoảng không nghe đó.
  let lastTick = { at: Date.now(), connected: listener.isConnected() };
  const beat = () => {
    const now = Date.now();
    const connected = listener.isConnected();
    if (lastTick.connected && now - lastTick.at > HEARTBEAT_STALE_MS) {
      const fromIso = new Date(lastTick.at).toISOString();
      recordSuspendGap(db, { fromIso, nowIso: new Date(now).toISOString(), listenerConnected: connected });
      log.warn({ from: fromIso, minutes: Math.round((now - lastTick.at) / 60_000) }, "Máy vừa ngủ dậy (hoặc daemon bị treo) - đã ghi khoảng không nghe");
    }
    lastTick = { at: now, connected };
    if (connected) setMeta(db, "listener_heartbeat_at", new Date(now).toISOString());
  };
  beat();
  every(HEARTBEAT_MS, beat);

  stops.push(
    startDirectoryLookupLoop({
      conn,
      db,
      log: log.child({ part: "directory" }),
      gapMs: env.DIRECTORY_CONTACT_LOOKUP_GAP_SECONDS * 1000,
      rateLimitPauseMs: env.DIRECTORY_RATE_LIMIT_PAUSE_MINUTES * 60_000,
    }),
  );

  if (env.MEDIA_DOWNLOAD_ENABLED) {
    const media = new MediaDownloadWorker({
      db,
      mediaDir: d.paths.mediaDir,
      log: log.child({ part: "media" }),
      maxBytes: env.MEDIA_MAX_MEGABYTES * 1024 * 1024,
      maxAttempts: env.MEDIA_MAX_ATTEMPTS,
      isConnected: listener.isConnected,
      fetchMedia: async (item) => {
        try {
          const m = await conn.downloadMedia(JSON.parse(item.rawJson));
          return { ok: true, stream: m.stream, mime: m.mime };
        } catch (err) {
          const status = (err as { status?: unknown; output?: { statusCode?: unknown } }).status ?? (err as { output?: { statusCode?: unknown } }).output?.statusCode;
          const message = err instanceof Error ? err.message : String(err);
          const expired = status === 404 || status === 410 || /expired|gone|404|410/i.test(message);
          // Điện thoại đã gửi lại mà không khóa nào giải được: xin lại nữa cũng vậy, đóng hẳn
          const permanent = (err as { permanent?: unknown }).permanent === true;
          return { ok: false, permanent, expired, error: message };
        }
      },
    });
    const swept = media.sweepTempFiles();
    if (swept > 0) log.info({ swept }, "Đã xóa file media tải dở từ lần chạy trước");
    media.start();
    stops.push(() => media.stop());
  }

  stops.push(startOutboxSender({ conn, db, env, log, isListenerConnected: listener.isConnected, isReadOnly: d.isReadOnly }));
  stops.push(startPhoneLookupLoop({ conn, db, env, log, isReadOnly: d.isReadOnly, isListenerConnected: listener.isConnected }));
  stops.push(startRecallAndReactionLoops({ conn, db, log, isReadOnly: d.isReadOnly, isListenerConnected: listener.isConnected }));
  stops.push(startSeenSyncLoop({ conn, db, log, isReadOnly: d.isReadOnly, isListenerConnected: listener.isConnected }));

  return {
    isListenerConnected: listener.isConnected,
    listenerRetry: listener.retryInfo,
    reconnectListenerNow: listener.reconnectNow,
    stop: () => {
      for (const stop of stops.reverse()) {
        try {
          stop();
        } catch (err) {
          log.warn({ err }, "Lỗi khi dừng một khối");
        }
      }
    },
  };
}
