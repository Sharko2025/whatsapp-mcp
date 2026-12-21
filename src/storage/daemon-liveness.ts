import type { DatabaseSync } from "node:sqlite";
import { outboxT } from "../i18n/server-text.js";
import type { Lang } from "../shared/i18n/lang.js";
import { getMeta } from "./thread-directory-store.js";

/** Heartbeat ghi mỗi phút khi listener nối; cũ hơn 3 phút là daemon/listener không còn chạy */
export const HEARTBEAT_STALE_MS = 3 * 60_000;

/**
 * Daemon có đang ở trạng thái gửi được không - để MCP báo ngay "daemon không
 * chạy" thay vì xếp tin vào hàng đợi rồi để nó nằm đó không ai gửi.
 * Đọc từ `meta` mà daemon ghi (hai tiến trình chung một DB). `lang`: ngôn ngữ của lý do (MCP truyền tiếng Anh).
 */
export function daemonSendReadiness(db: DatabaseSync, nowMs: number, lang: Lang): { ready: true } | { ready: false; reason: string } {
  const t = outboxT(lang);
  const state = getMeta(db, "daemon_session_state");
  if (state !== "running") {
    return {
      ready: false,
      reason: t.t("daemonNotReady", { state: state ?? t.t("daemonNeverRan") }),
    };
  }
  const heartbeat = getMeta(db, "listener_heartbeat_at");
  if (!heartbeat || nowMs - Date.parse(heartbeat) > HEARTBEAT_STALE_MS) {
    return {
      ready: false,
      reason: t.t("listenerStale", { heartbeat: heartbeat ?? t.t("heartbeatNone") }),
    };
  }
  return { ready: true };
}
