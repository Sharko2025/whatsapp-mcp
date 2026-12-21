import { Hono, type Context } from "hono";
import { resolveUploads, UploadRejected, type UploadUse } from "../../outbox/dashboard-upload-store.js";
import { enqueueSingle } from "../../outbox/enqueue-outbox-request.js";
import { recallProblem } from "../../outbox/outbox-recall-loop.js";
import { sweepStagedFiles } from "../../outbox/stage-scheduled-outbox-files.js";
import { requestRecall } from "../../storage/outbox-recall-store.js";
import { sendScheduledNow } from "../../storage/outbox-send-now-store.js";
import type { OutboxFile } from "../../storage/outbox-item-mapping.js";
import {
  approveDraft,
  cancelOutboxItem,
  getOutboxItem,
  listOutbox,
  outboxStatusCounts,
  type OutboxItem as StoredOutboxItem,
  type OutboxStatus,
} from "../../storage/outbox-store.js";
import { getKillSwitch, setKillSwitch } from "../../storage/send-control-store.js";
import { getSendSettings, updateSendSettings, type SendSettings } from "../../storage/send-settings-store.js";
import type { OutboxItem, OutboxListResponse, SendRequest, SettingsResponse } from "../dashboard-api-contract.js";
import type { DashboardContext } from "../dashboard-context.js";
import { toOutboxItemDto } from "../dashboard-dto-mappers.js";
import { BACKEND_TEXT_LANG, apiT, dashboardApiT, outboxT, requestLang } from "../../i18n/server-text.js";
import { localizeStoredText } from "../../i18n/stored-text.js";

const STATUSES = new Set<OutboxStatus>(["draft", "approved", "sending", "sent", "failed", "cancelled", "rejected"]);

/** Gửi tin từ dashboard, hàng đợi, cài đặt gửi, khóa khẩn cấp */
export function outboxAndSettingsRoutes(ctx: DashboardContext): Hono {
  const app = new Hono();
  const { db, env } = ctx;
  const itemOr404 = (id: number) => getOutboxItem(db, id);
  /** Mục hàng đợi cho web: lỗi gửi / thu hồi đã lưu đổi sang ngôn ngữ người đọc */
  const dto = (c: Context, item: StoredOutboxItem): OutboxItem => {
    const lang = requestLang(c);
    const d = toOutboxItemDto(db, item);
    return { ...d, error: localizeStoredText(d.error, lang), recallError: localizeStoredText(d.recallError, lang) };
  };
  const readOnlyError = (c: Context) => c.json({ error: outboxT(requestLang(c)).t("readOnly") }, 409);

  app.get("/outbox", (c) => {
    // Một hoặc nhiều trạng thái cách bằng dấu phẩy (tab "Lỗi" = failed,rejected); trạng thái lạ bị bỏ, không còn gì = tất cả
    const statuses = (c.req.query("status") ?? "").split(",").filter((s): s is OutboxStatus => STATUSES.has(s as OutboxStatus));
    const limit = Math.min(500, Math.max(1, Math.trunc(Number(c.req.query("limit"))) || 100));
    const items = listOutbox(db, { statuses, limit });
    return c.json({ items: items.map((i) => dto(c, i)), counts: outboxStatusCounts(db) } satisfies OutboxListResponse);
  });

  app.post("/outbox", async (c) => {
    const body = (await c.req.json().catch(() => null)) as Partial<SendRequest> | null;
    const lang = requestLang(c);
    const t = dashboardApiT(lang);
    if (!body || typeof body.threadId !== "string" || typeof body.text !== "string") {
      return c.json({ error: t.t("threadIdOrTextMissing") }, 400);
    }
    if (body.when !== "now" && body.when !== "schedule" && body.when !== "draft") {
      return c.json({ error: t.t("whenValues") }, 400);
    }
    const replyTo = body.replyToMessageId;
    if (replyTo !== undefined && (typeof replyTo !== "number" || !Number.isInteger(replyTo) || replyTo <= 0)) {
      return c.json({ error: t.t("replyToMustBeNumber") }, 400);
    }
    if (body.uploads !== undefined && !Array.isArray(body.uploads)) return c.json({ error: t.t("uploadsMustBeList") }, 400);
    const mentions = body.mentions;
    if (
      mentions !== undefined &&
      (!Array.isArray(mentions) || !mentions.every((m) => m && typeof m.userId === "string" && typeof m.text === "string" && m.text.length <= 200))
    ) {
      return c.json({ error: t.t("mentionsShape") }, 400);
    }
    let files: OutboxFile[] = [];
    try {
      files = resolveUploads(ctx.paths.outboxFilesDir, (body.uploads ?? []) as UploadUse[]);
    } catch (err) {
      if (err instanceof UploadRejected) return c.json({ error: err.localized(lang) }, 400);
      throw err;
    }
    const r = enqueueSingle(
      { db, env, readOnly: ctx.readOnly(), lang },
      {
        threadId: body.threadId,
        text: body.text,
        when: body.when,
        sendDate: body.sendDate,
        sendTime: body.sendTime,
        replyToMessageId: replyTo,
        files,
        styles: body.styles,
        mentions,
        createdBy: "dashboard",
      },
    );
    if (!r.ok) return c.json({ error: r.error }, 400);
    // Dọn file của các tin đã gửi xong / file tải lên bỏ dở từ lâu (thư mục mới tải thì được chừa)
    if (files.length > 0) sweepStagedFiles(db, ctx.paths.outboxFilesDir);
    return c.json(dto(c, itemOr404(r.ids[0]!)!));
  });

  app.get("/outbox/:id", (c) => {
    const item = itemOr404(Number(c.req.param("id")));
    return item ? c.json(dto(c, item)) : c.json({ error: apiT(c).t("outboxItemNotFound") }, 404);
  });

  app.post("/outbox/:id/approve", (c) => {
    if (ctx.readOnly()) return readOnlyError(c);
    const id = Number(c.req.param("id"));
    if (!approveDraft(db, id)) return c.json({ error: apiT(c).t("approveOnlyDrafts") }, 400);
    return c.json(dto(c, itemOr404(id)!));
  });

  // Thu hồi tin đã gửi: chỉ ghi yêu cầu, daemon thu hồi bằng phiên WhatsApp đang chạy (web tự hỏi lại kết quả)
  app.post("/outbox/:id/recall", (c) => {
    if (ctx.readOnly()) return readOnlyError(c);
    const item = itemOr404(Number(c.req.param("id")));
    if (!item) return c.json({ error: apiT(c).t("outboxItemNotFound") }, 404);
    const problem = recallProblem(db, item, requestLang(c));
    if (problem) return c.json({ error: problem }, 409);
    if (!requestRecall(db, item.id, new Date().toISOString())) return c.json({ error: apiT(c).t("recallAlreadyPending") }, 409);
    return c.json(dto(c, itemOr404(item.id)!));
  });

  // Tin lẻ đang hẹn giờ -> gửi ngay: chỉ dời giờ hẹn về bây giờ, daemon gửi ở lượt kế qua cổng gửi như mọi tin
  app.post("/outbox/:id/send-now", (c) => {
    if (ctx.readOnly()) return readOnlyError(c);
    const id = Number(c.req.param("id"));
    if (!sendScheduledNow(db, id)) return c.json({ error: apiT(c).t("sendNowOnlyScheduled") }, 400);
    return c.json(dto(c, itemOr404(id)!));
  });

  app.post("/outbox/:id/cancel", (c) => {
    const id = Number(c.req.param("id"));
    if (!cancelOutboxItem(db, id)) return c.json({ error: apiT(c).t("cancelOnlyUnsent") }, 400);
    return c.json(dto(c, itemOr404(id)!));
  });

  /** Lý do khóa khẩn cấp đã lưu (vd "Lỗi khi gửi #5: ...") đổi sang ngôn ngữ người đọc; lý do người dùng tự gõ giữ nguyên */
  const settingsResponse = (c: Context): SettingsResponse => {
    const killSwitch = getKillSwitch(db);
    return { settings: getSendSettings(db, env), killSwitch: { ...killSwitch, reason: localizeStoredText(killSwitch.reason, requestLang(c)) } };
  };

  app.get("/settings", (c) => c.json(settingsResponse(c)));

  app.put("/settings", async (c) => {
    const patch = (await c.req.json().catch(() => null)) as Partial<SendSettings> | null;
    if (!patch || typeof patch !== "object") return c.json({ error: apiT(c).t("invalidBody") }, 400);
    const r = updateSendSettings(db, env, patch, requestLang(c));
    return r.ok ? c.json(settingsResponse(c)) : c.json({ error: r.error }, 400);
  });

  app.post("/kill-switch", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { killed?: unknown; reason?: unknown } | null;
    if (typeof body?.killed !== "boolean") return c.json({ error: apiT(c).t("killedMustBeBoolean") }, 400);
    // Lý do mặc định lưu bằng ngôn ngữ chung của câu đã lưu, hiện lại theo ngôn ngữ người đọc
    const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 200) : outboxT(BACKEND_TEXT_LANG).t("killOnDashboard"); // câu lưu vào DB, đọc lại theo ngôn ngữ người đọc
    setKillSwitch(db, body.killed, body.killed ? reason : null);
    return c.json(settingsResponse(c));
  });

  return app;
}
