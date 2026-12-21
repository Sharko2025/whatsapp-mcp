import { MCP_LANG } from "../i18n/server-text.js";
import { localizeStoredText } from "../i18n/stored-text.js";
import { enqueueSingle, READ_ONLY_ERROR } from "../outbox/enqueue-outbox-request.js";
import { daemonSendReadiness } from "../storage/daemon-liveness.js";
import { cancelOutboxItem, getOutboxItem, type OutboxItem, type OutboxStatus } from "../storage/outbox-store.js";
import { getKillSwitch } from "../storage/send-control-store.js";
import type { SendToolContext } from "./outbox-send-tool-handlers.js";
import { toolError, toolOk, type ToolResult } from "./tool-result.js";

const POLL_MS = 500;
const FINAL_STATUSES = new Set<OutboxStatus>(["sent", "failed", "cancelled", "rejected"]);
type SendNowRequest = Omit<Parameters<typeof enqueueSingle>[1], "when" | "createdBy">;
const en = (text: string | null) => localizeStoredText(text, MCP_LANG);

/**
 * "Gửi ngay" của Claude (send_message, send_file): xếp hàng rồi CHỜ daemon gửi xong mới trả kết quả thật. Hết giờ chờ mà
 * daemon chưa giành mục thì hủy luôn (tin không đi muộn ngoài ý người dùng); đã giành thì tin đang đi - không gửi lại.
 */
export async function sendNowAndAwait(
  ctx: SendToolContext,
  req: SendNowRequest,
  o: { defaultWaitMs: number; describe: (item: OutboxItem) => string },
): Promise<ToolResult> {
  // Chốt DB của nick lúc gọi: người dùng đổi nick trong lúc chờ thì vẫn theo dõi đúng mục vừa xếp
  ctx = { ...ctx, db: ctx.db, readOnly: ctx.readOnly };
  if (ctx.readOnly) return toolError(READ_ONLY_ERROR);
  const now = (ctx.now ?? (() => new Date()))();
  const readiness = daemonSendReadiness(ctx.db, now.getTime(), MCP_LANG);
  if (!readiness.ready) return toolError(`Can't send yet: ${readiness.reason}`);
  // Đang khóa thì báo thẳng, không xếp hàng: tin nằm chờ rồi bị viết lại và gửi lại
  // nhiều bản khi người dùng mở khóa là đúng kiểu sự cố cần tránh
  const kill = getKillSwitch(ctx.db);
  if (kill.killed) {
    return toolError(`Not sent: Emergency stop is ON (${en(kill.reason) ?? "unknown reason"}). The user needs to turn it off on the dashboard.`);
  }

  const r = enqueueSingle({ ...ctx, lang: MCP_LANG }, { ...req, when: "now", createdBy: "mcp" });
  if (!r.ok) return toolError(r.error);
  const id = r.ids[0]!;

  const sleep = ctx.sleep ?? ((ms: number) => new Promise<void>((res) => setTimeout(res, ms)));
  const waitMs = ctx.waitTimeoutMs ?? o.defaultWaitMs;
  const deadline = Date.now() + waitMs;
  let item = getOutboxItem(ctx.db, id);
  while (item && !FINAL_STATUSES.has(item.status) && Date.now() < deadline) {
    await sleep(POLL_MS);
    item = getOutboxItem(ctx.db, id);
  }
  if (!item) return toolError(`Item #${id} disappeared from the outbox.`);
  if (item.status === "sent") return toolOk(`${o.describe(item)} (item #${id}, msgId ${item.sentMsgId}).`);
  if (item.status === "failed") return toolError(`Send failed (item #${id}): ${en(item.error) ?? "unknown error"}`);
  if (FINAL_STATUSES.has(item.status)) return toolError(`Item #${id} was ${item.status}; not sent.`);
  if (cancelOutboxItem(ctx.db, id)) {
    return toolError(`The daemon didn't send it within ${Math.round(waitMs / 1000)} seconds, so item #${id} was CANCELLED: the message was NOT sent. Check the dashboard and try again.`);
  }
  return toolError(`Item #${id} is being sent but not confirmed yet. Do NOT send it again; check the result with list_outbox.`);
}
