import { MCP_LANG } from "../i18n/server-text.js";
import { localizeStoredText } from "../i18n/stored-text.js";
import { getKillSwitch } from "../storage/send-control-store.js";
import { attachmentStatusCounts } from "../storage/attachment-queue-store.js";
import { listenerGaps, recentConnectionEvents } from "../storage/connection-event-store.js";
import { HEARTBEAT_STALE_MS } from "../storage/daemon-liveness.js";
import { annotateGapsWithBackfill } from "../storage/listener-gap-backfill.js";
import { getMeta } from "../storage/thread-directory-store.js";
import type { ReadToolContext } from "./archive-read-tool-handlers.js";
import { describeListenerGaps } from "./archive-sync-status-gaps.js";
import { formatLocalTime } from "./format-messages-for-model.js";
import { toolOk, type ToolResult } from "./tool-result.js";

const GAP_LOOKBACK_DAYS = 7;

/**
 * Báo TRUNG THỰC kho đang phủ tới đâu: các khoảng listener không nghe (kèm đã
 * lấy bù đủ hay có thể thiếu), media chưa tải, trạng thái cổng gửi. Khoảng có thể thiếu
 * thì model phải nói "có thể thiếu tin" thay vì khẳng định "không có tin nào".
 */
export function syncStatusTool(ctx: ReadToolContext & { readonly readOnly: boolean }): ToolResult {
  const { db, env } = ctx;
  const tz = env.ARCHIVE_TIMEZONE;
  const t = (iso: string | null) => formatLocalTime(iso, tz);

  const counts = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM messages) AS messages, (SELECT COUNT(*) FROM threads) AS threads,
         (SELECT MIN(sent_at) FROM messages) AS oldest, (SELECT MAX(sent_at) FROM messages) AS newest`,
    )
    .get() as { messages: number; threads: number; oldest: string | null; newest: string | null };
  const bySource = db.prepare("SELECT source, COUNT(*) AS n FROM messages GROUP BY source").all() as Array<{
    source: string;
    n: number;
  }>;
  const outbox = db.prepare("SELECT status, COUNT(*) AS n FROM outbox GROUP BY status").all() as Array<{
    status: string;
    n: number;
  }>;

  const since = new Date(Date.now() - GAP_LOOKBACK_DAYS * 86_400_000).toISOString();
  const heartbeat = getMeta(db, "listener_heartbeat_at");
  const gaps = annotateGapsWithBackfill(
    db,
    listenerGaps(db, since, { lastHeartbeatAt: heartbeat, nowIso: new Date().toISOString(), staleAfterMs: HEARTBEAT_STALE_MS }),
  );
  const sessionState = getMeta(db, "daemon_session_state");
  const events = recentConnectionEvents(db, 8);
  const kill = getKillSwitch(db);
  const media = attachmentStatusCounts(db);

  const lines = [
    `Account: ${getMeta(db, "self_display_name") ?? "?"} (number ${getMeta(db, "self_uid") ?? "?"}), folder ${ctx.accountId}.`,
    `Archive: ${counts.messages} messages, ${counts.threads} conversations, from ${t(counts.oldest)} to ${t(counts.newest)} (${tz} time).`,
    `By source: ${bySource.map((s) => `${s.source}=${s.n}`).join(", ") || "none yet"}.`,
    `Listener: last heartbeat ${t(heartbeat)}.`,
    describeListenerGaps(gaps, t, GAP_LOOKBACK_DAYS),
    `Latest connection events: ${events.map((e) => `${t(e.at)} ${e.kind}${e.code !== null ? `(${e.code})` : ""}`).join("; ") || "none yet"}.`,
    `Media: ${Object.entries(media).map(([k, v]) => `${k}=${v}`).join(", ") || "none yet"}.`,
    `Outbox: ${outbox.map((o) => `${o.status}=${o.n}`).join(", ") || "empty"}.`,
    // Số Chỉ đọc: daemon chạy vẫn không gửi gì, nên không được để model hiểu "running" là gửi được
    ctx.readOnly
      ? `Daemon: ${sessionState ?? "never started"}. This number is READ-ONLY: nothing can be drafted or sent (the user turns sending on in the dashboard).`
      : `Daemon: ${sessionState ?? "never started"} (running = able to send); Emergency stop ${kill.killed ? `is ON (${localizeStoredText(kill.reason, MCP_LANG)})` : "is off"}.`,
    "Sources: live = received while listening; history_sync = history the phone sent when the device was linked (WhatsApp " +
      "sends only part of it, how much depends on the phone); messages older than that are not in the archive. Media: pending = " +
      "waiting to download, expired = WhatsApp's servers no longer have the file, failed = failed after several attempts.",
  ];
  return toolOk(lines.join("\n"));
}
