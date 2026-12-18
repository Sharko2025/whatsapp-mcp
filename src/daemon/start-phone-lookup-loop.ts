import type { DatabaseSync } from "node:sqlite";
import type { Logger } from "pino";
import type { AppEnv } from "../config/env-schema.js";
import { startOfTodayUtc } from "../shared/local-date-range.js";
import { countLookupAttemptsSince, lastLookupAttemptAt, markLookupResult, nextPendingPhoneLookup } from "../storage/phone-lookup-store.js";
import { getKillSwitch } from "../storage/send-control-store.js";
import { getSendSettings } from "../storage/send-settings-store.js";
import type { WhatsAppConnection } from "../whatsapp/whatsapp-port.js";

const IDLE_MS = 10_000;
const BLOCKED_MS = 30_000;
const MAX_WAIT_MS = 5 * 60_000;

/**
 * Vòng tra số của daemon: MỘT số mỗi lượt (onWhatsApp), nhịp ngẫu nhiên dài, trần ngày rất thấp (mặc định 5, 0 = tắt).
 * Chỉ đọc / khóa khẩn cấp / chưa nối thì không gọi WhatsApp. Lỗi thì đánh hỏng số đó, không thử lại tự động.
 */
export function startPhoneLookupLoop(d: {
  conn: WhatsAppConnection;
  db: DatabaseSync;
  env: AppEnv;
  log: Logger;
  isReadOnly: () => boolean;
  isListenerConnected: () => boolean;
  now?: () => Date;
  random?: () => number;
}): () => void {
  const log = d.log.child({ part: "phone-lookup" });
  let gapMs = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;

  const tick = async (): Promise<number> => {
    const now = (d.now ?? (() => new Date()))();
    const phone = nextPendingPhoneLookup(d.db);
    if (!phone) return IDLE_MS;
    if (d.isReadOnly() || getKillSwitch(d.db).killed || !d.isListenerConnected()) return BLOCKED_MS;
    const s = getSendSettings(d.db, d.env);
    if (s.lookupDailyCap === 0 || countLookupAttemptsSince(d.db, startOfTodayUtc(d.env.ARCHIVE_TIMEZONE, now)) >= s.lookupDailyCap) return MAX_WAIT_MS;
    const last = lastLookupAttemptAt(d.db);
    const readyAt = (last ? Date.parse(last) : 0) + gapMs;
    if (readyAt > now.getTime()) return Math.min(MAX_WAIT_MS, readyAt - now.getTime());
    const iso = now.toISOString();
    try {
      const [r] = await d.conn.onWhatsApp([phone]);
      markLookupResult(d.db, phone, r?.exists ? { status: "found", userId: r.jid } : { status: "not_on_whatsapp" }, iso);
      log.info({ found: r?.exists === true }, "Đã tra một số");
    } catch (err) {
      markLookupResult(d.db, phone, { status: "failed", message: err instanceof Error ? err.message : String(err) }, iso);
      log.warn({ err }, "Tra số hỏng");
    }
    const rnd = (d.random ?? Math.random)();
    gapMs = Math.round((s.lookupMinGapSeconds + rnd * (s.lookupMaxGapSeconds - s.lookupMinGapSeconds)) * 1000);
    return gapMs;
  };

  const loop = async () => {
    if (stopped) return;
    let delay = IDLE_MS;
    try {
      delay = await tick();
    } catch (err) {
      log.error({ err }, "Vòng tra số gặp lỗi");
    }
    if (!stopped) timer = setTimeout(loop, Math.max(1_000, delay));
  };
  timer = setTimeout(loop, 5_000);
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}
