import { Hono, type Context } from "hono";
import { UnknownAccountError } from "../../daemon/whatsapp-account-manager.js";
import { LoginCooldownError } from "../../daemon/login-cooldown.js";
import type { AccountsResponse } from "../dashboard-api-contract.js";
import type { DashboardAppContext } from "../dashboard-context.js";

/** Danh sách số, đổi số, và điều khiển phiên WhatsApp của số đang dùng (liên kết, chạy, dừng, hủy liên kết) */
export function accountAndSessionRoutes(ctx: DashboardAppContext): Hono {
  const app = new Hono();
  const { accounts } = ctx;

  /** Chạy một thao tác rồi trả trạng thái phiên; lỗi biết trước thành câu báo dễ hiểu */
  const act = async (c: Context, work: () => unknown) => {
    try {
      await work();
    } catch (err) {
      if (err instanceof LoginCooldownError) return c.json({ error: err.message }, 429);
      if (err instanceof UnknownAccountError) return c.json({ error: err.message }, 404);
      throw err;
    }
    return c.json(accounts.status());
  };

  app.get("/accounts", (c) => c.json({ accounts: accounts.accounts() } satisfies AccountsResponse));
  app.post("/accounts/:id/activate", (c) => act(c, () => accounts.switchTo(c.req.param("id"))));
  // Bật / tắt Chỉ đọc. Mở gửi là quyết định của người dùng: dashboard hỏi xác nhận trước khi gọi
  app.post("/accounts/:id/read-only", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { readOnly?: unknown } | null;
    if (typeof body?.readOnly !== "boolean") return c.json({ error: "readOnly phải là true hoặc false" }, 400);
    try {
      accounts.setReadOnly(c.req.param("id"), body.readOnly);
    } catch (err) {
      if (err instanceof UnknownAccountError) return c.json({ error: err.message }, 404);
      throw err;
    }
    return c.json({ accounts: accounts.accounts() } satisfies AccountsResponse);
  });

  app.get("/session", (c) => c.json(accounts.status()));
  app.post("/session/link", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { phone?: unknown } | null;
    const phone = typeof body?.phone === "string" && body.phone.trim() ? body.phone.replace(/\D/g, "") : undefined;
    if (phone !== undefined && !/^\d{8,15}$/.test(phone)) return c.json({ error: "Số điện thoại phải gồm mã nước + số, vd 84901234567" }, 400);
    return act(c, () => accounts.startLink(phone));
  });
  app.post("/session/start", (c) => act(c, () => accounts.startActive()));
  app.post("/session/stop", (c) => act(c, () => accounts.stopActive()));
  app.post("/session/reconnect", (c) => act(c, () => void accounts.reconnectActive()));
  app.post("/session/logout", (c) => act(c, () => accounts.logoutActive()));
  return app;
}
