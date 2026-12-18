import type { DatabaseSync } from "node:sqlite";

/**
 * Kết quả mỗi đợt lịch sử điện thoại gửi (lúc liên kết, và khi nối lại sau một quãng rớt - WhatsApp gửi tin lỡ trong
 * các đợt `messaging-history.set`). Dùng để trả lời "khoảng listener không nghe này đã lấy bù đủ chưa" thay vì đoán.
 * - `complete`: WhatsApp báo đợt cuối (`isLatest`) / tiến độ 100%.
 * - `incomplete`: dừng dở (mất kết nối giữa chừng, đợt cuối không về).
 * - `new_session`: vừa liên kết lại - lịch sử chỉ gồm những gì điện thoại chọn gửi.
 */
export type BackfillOutcome = "complete" | "incomplete" | "new_session";
export type BackfillRun = {
  queue: string;
  startedAt: string;
  finishedAt: string;
  pages: number;
  items: number;
  outcome: BackfillOutcome;
  detail: string | null;
};
export type GapBackfillStatus = "filled" | "incomplete" | "unknown";
export type GapBackfill = { status: GapBackfillStatus; items: number; detail: string | null };

/** Chỉ hai hàng chờ TIN quyết định khoảng có thiếu tin không (cảm xúc / sự kiện nhóm không tính) */
const MESSAGE_QUEUES = ["history_sync"] as const;
/** Lượt lấy bù của một khoảng là lượt chạy quanh lúc nối lại: hơi sớm hơn (mốc sự kiện lệch vài giây) tới nửa tiếng sau */
const WINDOW_BEFORE_MS = 2 * 60_000;
const WINDOW_AFTER_MS = 30 * 60_000;
const NEW_SESSION_DETAIL = "Vừa liên kết lại thiết bị - lịch sử chỉ gồm những gì điện thoại chọn gửi; tin cũ hơn nhập từ WhatsApp Desktop hoặc file Xuất đoạn chat";

export function recordBackfillRun(db: DatabaseSync, r: BackfillRun): void {
  db.prepare(
    "INSERT INTO backfill_runs (queue, started_at, finished_at, pages, items, outcome, detail) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(r.queue, r.startedAt, r.finishedAt, r.pages, r.items, r.outcome, r.detail);
}

/** Đăng nhập lại bằng QR sau một quãng không nghe: ghi cho cả hai hàng chờ tin là phiên mới (lấy bù không đủ) */
export function recordNewSessionBackfill(db: DatabaseSync, atIso: string): void {
  for (const queue of MESSAGE_QUEUES) {
    recordBackfillRun(db, { queue, startedAt: atIso, finishedAt: atIso, pages: 0, items: 0, outcome: "new_session", detail: NEW_SESSION_DETAIL });
  }
}

/**
 * Khoảng không nghe kết thúc (nối lại) lúc `gapEndIso` đã được lấy bù đủ chưa:
 * - có lượt `new_session` quanh lúc đó: có thể thiếu;
 * - cả hai hàng chờ tin có lượt xong trong cửa sổ: đủ (cộng số tin Zalo gửi lại);
 * - có lượt dừng dở mà chưa lượt nào xong: có thể thiếu, kèm lý do;
 * - còn lại (không có lượt nào - khoảng trước khi có bảng này, hay nối lại liền bị bỏ qua): chưa rõ.
 */
export function backfillForGap(db: DatabaseSync, gapEndIso: string): GapBackfill {
  const end = Date.parse(gapEndIso);
  const rows = db
    .prepare(
      `SELECT queue, items, outcome, detail FROM backfill_runs
       WHERE started_at >= ? AND started_at <= ? AND queue = 'history_sync'
       ORDER BY started_at, id`,
    )
    .all(new Date(end - WINDOW_BEFORE_MS).toISOString(), new Date(end + WINDOW_AFTER_MS).toISOString()) as Array<{
    queue: string;
    items: number;
    outcome: BackfillOutcome;
    detail: string | null;
  }>;
  const newSession = rows.find((r) => r.outcome === "new_session");
  if (newSession) return { status: "incomplete", items: 0, detail: newSession.detail };
  const complete = MESSAGE_QUEUES.map((q) => rows.find((r) => r.queue === q && r.outcome === "complete"));
  if (complete.every(Boolean)) return { status: "filled", items: complete.reduce((n, r) => n + Number(r!.items), 0), detail: null };
  const stopped = rows.find((r) => r.outcome === "incomplete");
  if (stopped) return { status: "incomplete", items: 0, detail: stopped.detail };
  return { status: "unknown", items: 0, detail: null };
}
