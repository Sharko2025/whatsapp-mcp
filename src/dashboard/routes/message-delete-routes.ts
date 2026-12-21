import { Hono, type Context } from "hono";
import { deleteMessagesFromArchive, MAX_DELETE_PER_REQUEST, previewMessageDeletion } from "../../archive/delete-messages-from-archive.js";
import type { MessageDeleteRequest, MessageDeletePreview, MessageDeleteResult } from "../dashboard-api-contract.js";
import type { DashboardContext } from "../dashboard-context.js";
import { apiT, type DashboardApiT } from "../../i18n/server-text.js";

/** Số tin trong kho hợp lệ: mảng số nguyên dương, không rỗng, không quá trần mỗi lần */
function parseIds(body: Partial<MessageDeleteRequest> | null, t: DashboardApiT): number[] | string {
  const ids = body?.ids;
  if (!Array.isArray(ids) || ids.length === 0) return t.t("noMessagesSelected");
  if (ids.length > MAX_DELETE_PER_REQUEST) return t.t("deleteLimit", { max: MAX_DELETE_PER_REQUEST });
  if (!ids.every((id) => typeof id === "number" && Number.isInteger(id) && id > 0)) return t.t("idsMustBeMessageNumbers");
  return ids;
}

/**
 * Xóa tin khỏi KHO (không đụng WhatsApp): xem trước cái sẽ mất cho hộp xác nhận, rồi xóa thật. Xóa cả trên số Chỉ đọc
 * vì chỉ đụng dữ liệu trên máy, không gọi WhatsApp.
 */
export function messageDeleteRoutes(ctx: DashboardContext): Hono {
  const app = new Hono();
  const idsOf = async (c: Context) => parseIds((await c.req.json().catch(() => null)) as Partial<MessageDeleteRequest> | null, apiT(c));

  app.post("/messages/delete-preview", async (c) => {
    const ids = await idsOf(c);
    if (typeof ids === "string") return c.json({ error: ids }, 400);
    return c.json(previewMessageDeletion(ctx.db, ids) satisfies MessageDeletePreview);
  });

  app.post("/messages/delete", async (c) => {
    const ids = await idsOf(c);
    if (typeof ids === "string") return c.json({ error: ids }, 400);
    const r = deleteMessagesFromArchive(ctx.db, ctx.paths.mediaDir, ids);
    return c.json(r satisfies MessageDeleteResult);
  });
  return app;
}
