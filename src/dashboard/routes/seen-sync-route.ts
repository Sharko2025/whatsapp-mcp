import { Hono } from "hono";
import {
  isSeenSyncEnabled,
  isAccountSeenStatusRequested,
  readAccountSeenStatus,
  requestAccountSeenStatus,
  setSeenSyncEnabled,
} from "../../storage/seen-sync-setting-store.js";
import type { SeenSyncResponse } from "../dashboard-api-contract.js";
import type { DashboardContext } from "../dashboard-context.js";
import { apiT } from "../../i18n/server-text.js";

/**
 * Cài đặt > Đồng bộ: nút "Đồng bộ đã đọc sang điện thoại" của số đang dùng, kèm trạng thái "Thông báo đã xem" trong WhatsApp. Route chỉ
 * ghi vào kho; daemon báo đã xem và hỏi cài đặt WhatsApp (web tự hỏi lại tới khi có kết quả).
 */
export function seenSyncRoute(ctx: DashboardContext): Hono {
  const app = new Hono();
  const { db } = ctx;
  const response = (): SeenSyncResponse => ({
    enabled: isSeenSyncEnabled(db),
    accountShowsSeen: readAccountSeenStatus(db)?.shown ?? null,
    checking: isAccountSeenStatusRequested(db),
  });

  app.get("/seen-sync", (c) => c.json(response()));

  app.put("/seen-sync", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { enabled?: unknown } | null;
    if (typeof body?.enabled !== "boolean") return c.json({ error: apiT(c).t("enabledMustBeBoolean") }, 400);
    setSeenSyncEnabled(db, body.enabled);
    return c.json(response());
  });

  app.post("/seen-sync/check", (c) => {
    requestAccountSeenStatus(db, new Date().toISOString());
    return c.json(response());
  });
  return app;
}
