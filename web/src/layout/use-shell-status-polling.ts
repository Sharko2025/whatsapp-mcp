import { useCallback, useEffect, useRef, useState } from "react";
import type { SessionState, SessionStatus } from "../archive-api-types";
import { api } from "../dashboard-api-client";
import type { KillSwitchState } from "./dashboard-shell-context";

const SLOW_MS = 15_000;
const FAST_MS = 2_000;
/** Đang ở các trạng thái này thì màn hình phải đổi theo từng giây (QR, đăng nhập) */
const FAST_STATES = new Set<SessionState>(["qr_pending", "logging_in"]);
/** Sau một thao tác, hỏi dồn trong khoảng này: server có thể đổi trạng thái chậm một nhịp */
const BOOST_MS = 10_000;
/** Một lượt hỏi treo quá chừng này thì bỏ, hỏi lại: không để một yêu cầu treo làm dừng hẳn vòng hỏi */
const REQUEST_TIMEOUT_MS = 10_000;

/** Lời hứa hết giờ thì báo lỗi (lượt hỏi bị bỏ, vòng hỏi chạy tiếp) */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const t = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
  });
  return Promise.race([p, t]).finally(() => clearTimeout(timer));
}

/** Nhịp hỏi tiếp: chưa tải được lần nào (trang còn "Đang tải") thì hỏi lại nhanh */
export function nextPollDelay(o: { loaded: boolean; fastState: boolean; boosting: boolean }): number {
  return !o.loaded || o.fastState || o.boosting ? FAST_MS : SLOW_MS;
}

/**
 * Hỏi định kỳ phiên WhatsApp + khóa khẩn cấp cho sidebar và các trang.
 *
 * Nhịp phiên tự co giãn: 15 giây bình thường, 2 giây khi đang chờ quét QR hoặc
 * đang đăng nhập. Không tách vòng 2 giây riêng ở trang Tài khoản: hai vòng cùng
 * hỏi `/api/session` thì sidebar và trang có lúc hiện hai trạng thái khác nhau.
 */
export function useShellStatusPolling(enabled: boolean) {
  const [session, setSession] = useState<SessionStatus | null>(null);
  const [killSwitch, setKillSwitch] = useState<KillSwitchState | null>(null);
  const boostUntil = useRef(0);
  // Đổi số này là khởi động lại vòng hỏi ngay (hủy hẹn giờ đang chờ)
  const [restartKey, setRestartKey] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let loaded = false;

    const tick = async () => {
      let state: SessionState | null = null;
      try {
        const s = await withTimeout(api.session(), REQUEST_TIMEOUT_MS);
        if (stopped) return;
        setSession(s);
        state = s.state;
        loaded = true;
      } catch {
        // Lỗi mạng thoáng qua hay treo: giữ trạng thái cũ, lượt sau hỏi lại (chưa tải được lần nào thì hỏi lại nhanh)
      }
      if (stopped) return;
      timer = setTimeout(tick, nextPollDelay({ loaded, fastState: state !== null && FAST_STATES.has(state), boosting: Date.now() < boostUntil.current }));
    };
    void tick();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [enabled, restartKey]);

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    const load = () =>
      api
        .settings()
        .then((r) => !stopped && setKillSwitch(r.killSwitch))
        .catch(() => undefined);
    void load();
    const timer = setInterval(load, SLOW_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [enabled]);

  const applySession = useCallback((s: SessionStatus) => {
    setSession(s);
    boostUntil.current = Date.now() + BOOST_MS;
    setRestartKey((k) => k + 1);
  }, []);

  return { session, killSwitch, applySession, applyKillSwitch: setKillSwitch };
}
