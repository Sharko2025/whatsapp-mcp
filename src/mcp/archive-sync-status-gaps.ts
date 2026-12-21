import { MCP_LANG } from "../i18n/server-text.js";
import { localizeStoredText } from "../i18n/stored-text.js";
import type { ListenerGap } from "../storage/connection-event-store.js";

/** Chữ cho kết quả lấy bù của một khoảng (đã gắn bởi `annotateGapsWithBackfill`) */
function backfillText(g: ListenerGap): string {
  const inGap = `the archive has ${g.messagesInGap ?? 0} message(s) in this period`;
  if (g.backfill === "filled") return ` - FULLY BACKFILLED (the phone resent ${g.backfillItems ?? 0} message(s); ${inGap})`;
  if (g.backfill === "incomplete") {
    const detail = g.backfillDetail ? localizeStoredText(g.backfillDetail, MCP_LANG) : "the backfill stopped part-way";
    return ` - MESSAGES MAY BE MISSING: ${detail}; ${inGap}. Recover them with a sync from the phone on the dashboard`;
  }
  if (g.backfill === "unknown") return ` - unknown whether it was fully backfilled (${inGap}; to be sure, sync that day from the phone)`;
  if (g.backfill === "synced") return ` - SYNCED FROM THE PHONE (${inGap})`;
  return "";
}

/**
 * Phần "khoảng KHÔNG nghe" của sync_status: mỗi khoảng ghi lúc nào, vì sao, và đã lấy bù đủ chưa. Trước đây mọi khoảng
 * bị gọi chung là "tin có thể thiếu", nên một khoảng máy ngủ đã lấy bù đủ vẫn bị hiểu là thiếu tin.
 */
export function describeListenerGaps(gaps: ListenerGap[], t: (iso: string | null) => string, lookbackDays: number): string {
  if (gaps.length === 0) return `No listening gaps recorded in the last ${lookbackDays} days.`;
  const n = (s: ListenerGap["backfill"]) => gaps.filter((g) => g.backfill === s).length;
  const lines = gaps.map(
    (g) =>
      `  - ${t(g.from)} -> ${g.to ? t(g.to) : "STILL NOT RECONNECTED"}` +
      (g.closeCode !== null ? ` (code ${g.closeCode})` : "") +
      (g.asleep ? " (computer asleep / daemon frozen)" : "") +
      (g.suspected ? " (heartbeat is stale - the daemon is probably not running)" : "") +
      backfillText(g),
  );
  return (
    `Periods NOT listening in the last ${lookbackDays} days: ${n("filled")} fully backfilled, ${n("incomplete")} may be missing ` +
    `messages, ${n("unknown")} unknown, ${n("synced")} synced from the phone (unknown: periods from before the archive recorded ` +
    `backfill results, or quick reconnects that asked for no backfill):\n${lines.join("\n")}`
  );
}
