import { BACKEND_TEXT_LANG, MCP_LANG, outboxT } from "../i18n/server-text.js";
import { localizeStoredText } from "../i18n/stored-text.js";
import { READ_ONLY_ERROR } from "../outbox/enqueue-outbox-request.js";
import { recallProblem } from "../outbox/outbox-recall-loop.js";
import { daemonSendReadiness } from "../storage/daemon-liveness.js";
import { markRecallFailed, requestRecall } from "../storage/outbox-recall-store.js";
import { getOutboxItem } from "../storage/outbox-store.js";
import type { SendToolContext } from "./outbox-send-tool-handlers.js";
import { toolError, toolOk, type ToolResult } from "./tool-result.js";

/**
 * Lệnh `recall_message`: thu hồi một tin kho đã gửi, CHỈ khi người dùng bảo (người dùng chốt 2026-11-08). Tool chỉ GHI yêu
 * cầu; daemon thu hồi bằng phiên WhatsApp đang chạy rồi tool báo kết quả thật. Hết giờ chờ mà daemon chưa làm thì bỏ yêu cầu,
 * để tin không bị thu hồi muộn ngoài ý người dùng.
 */
const DEFAULT_WAIT_MS = 30_000;
const POLL_MS = 500;

export async function recallMessageTool(ctx: SendToolContext, args: { id: number }): Promise<ToolResult> {
  if (ctx.readOnly) return toolError(READ_ONLY_ERROR);
  const item = getOutboxItem(ctx.db, args.id);
  if (!item) return toolError(`There is no item #${args.id} in the outbox.`);
  const problem = recallProblem(ctx.db, item, MCP_LANG);
  if (problem) return toolError(`Not deleting #${args.id}: ${problem}`);
  const now = (ctx.now ?? (() => new Date()))();
  const readiness = daemonSendReadiness(ctx.db, now.getTime(), MCP_LANG);
  if (!readiness.ready) return toolError(`Can't delete yet: ${readiness.reason}`);
  if (!requestRecall(ctx.db, item.id, now.toISOString())) return toolError(`Item #${args.id} is already waiting to be deleted.`);

  const sleep = ctx.sleep ?? ((ms: number) => new Promise<void>((res) => setTimeout(res, ms)));
  const deadline = Date.now() + (ctx.waitTimeoutMs ?? DEFAULT_WAIT_MS);
  let current = getOutboxItem(ctx.db, item.id);
  while (current && !current.recalledAt && !current.recallError && Date.now() < deadline) {
    await sleep(POLL_MS);
    current = getOutboxItem(ctx.db, item.id);
  }
  if (current?.recalledAt) return toolOk(`Deleted message #${item.id} for everyone (msgId ${item.sentMsgId}) in thread_id=${item.threadId}.`);
  if (current?.recallError) return toolError(`Could not delete #${item.id}: ${localizeStoredText(current.recallError, MCP_LANG)}`);
  // Câu lưu vào DB (BACKEND_TEXT_LANG); dashboard đổi sang ngôn ngữ người đọc lúc đọc
  if (markRecallFailed(ctx.db, item.id, outboxT(BACKEND_TEXT_LANG).t("recallDaemonTimeout"))) {
    return toolError(`The daemon didn't delete it in time, so the request was dropped: message #${item.id} was NOT deleted. Check the dashboard and try again.`);
  }
  return getOutboxItem(ctx.db, item.id)?.recalledAt
    ? toolOk(`Deleted message #${item.id} for everyone (msgId ${item.sentMsgId}).`)
    : toolError(`The result of deleting #${item.id} is unknown; check list_outbox.`);
}
