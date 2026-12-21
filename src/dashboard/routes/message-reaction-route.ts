import { Hono } from "hono";
import { reactToArchivedMessage } from "../../outbox/request-message-reaction.js";
import type { ReactRequest, ReactResult } from "../dashboard-api-contract.js";
import type { DashboardContext } from "../dashboard-context.js";
import { apiT, outboxT, requestLang } from "../../i18n/server-text.js";
import { localizeStoredText } from "../../i18n/stored-text.js";

const WAIT_MS = 8_000;

/**
 * POST /messages/:id/react { icon } - thả cảm xúc vào tin. Ghi yêu cầu cho daemon rồi chờ tối đa vài giây để báo
 * kết quả; quá giờ thì bỏ yêu cầu (không thả muộn). Cảm xúc hiện trên tin khi listener ghi lại (dashboard tự tải lại).
 */
export function messageReactionRoute(ctx: DashboardContext): Hono {
  const app = new Hono();
  app.post("/messages/:id/react", async (c) => {
    const id = Number(c.req.param("id"));
    const body = (await c.req.json().catch(() => null)) as Partial<ReactRequest> | null;
    if (!Number.isInteger(id) || id <= 0) return c.json({ error: apiT(c).t("invalidMessageNumber") }, 400);
    if (typeof body?.icon !== "string") return c.json({ error: apiT(c).t("invalidReaction") }, 400);
    const lang = requestLang(c);
    if (ctx.readOnly()) return c.json({ error: outboxT(lang).t("readOnly") }, 400);
    const r = await reactToArchivedMessage(ctx.db, id, body.icon, { waitMs: WAIT_MS, lang });
    if (r.ok) return c.json({ ok: true } satisfies ReactResult);
    // Lỗi daemon ghi vào DB (vd "WhatsApp không nhận: ...") đổi sang ngôn ngữ người đọc
    return c.json({ error: localizeStoredText(r.error, lang) }, r.timedOut ? 504 : 400);
  });
  return app;
}
