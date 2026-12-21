import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { READ_ONLY_ERROR } from "../outbox/enqueue-outbox-request.js";
import { startOfTodayUtc } from "../shared/local-date-range.js";
import { cancelPendingPhoneLookups, countLookupAttemptsSince, getPhoneLookups, normalizePhone, queuePhoneLookups } from "../storage/phone-lookup-store.js";
import { getSendSettings } from "../storage/send-settings-store.js";
import type { SendToolContext } from "./outbox-send-tool-handlers.js";
import { safeToolHandler, toolError, toolOk, type ToolResult } from "./tool-result.js";

export type LookupPhonesArgs = { phones: string[]; cancel?: boolean };
/** Mỗi lần gọi tối đa chừng này số: trần ngày của daemon rất thấp, danh sách dài chỉ nằm chờ */
const MAX_PHONES = 20;

/**
 * lookup_phones: xếp số vào hàng tra (daemon gọi WhatsApp onWhatsApp TỪNG số, trần ngày RẤT thấp - tra nhiều số là dấu
 * hiệu bị khóa nick đã biết) và báo kết quả đã có. Số có WhatsApp KHÔNG tự thành người nhận được: cổng gửi vẫn chỉ cho
 * gửi tới hội thoại đã có / người trong danh bạ điện thoại.
 */
export function lookupPhonesTool(ctx: SendToolContext, a: LookupPhonesArgs): ToolResult {
  if (ctx.readOnly) return toolError(READ_ONLY_ERROR);
  const now = (ctx.now ?? (() => new Date()))();
  if (a.cancel) return toolOk(`Dropped ${cancelPendingPhoneLookups(ctx.db)} number(s) still waiting for lookup.`);
  const settings = getSendSettings(ctx.db, ctx.env);
  if (settings.lookupDailyCap === 0) return toolError("Phone number lookup is off (daily cap = 0): WhatsApp can ban a number that looks up many numbers. The user can turn it on in Settings › Sending and limits only if really needed.");
  const phones: string[] = [];
  const bad: string[] = [];
  for (const p of a.phones) {
    const n = normalizePhone(p);
    if (n) phones.push(n);
    else bad.push(p);
  }
  if (phones.length > MAX_PHONES) return toolError(`At most ${MAX_PHONES} numbers per call (the daemon looks up only ${settings.lookupDailyCap} numbers a day).`);
  const queued = queuePhoneLookups(ctx.db, [...new Set(phones)], now.toISOString());
  const rows = getPhoneLookups(ctx.db, [...new Set(phones)]);
  const used = countLookupAttemptsSince(ctx.db, startOfTodayUtc(ctx.env.ARCHIVE_TIMEZONE, now));
  const lines = rows.map((r) =>
    r.status === "found"
      ? `+${r.phone}: HAS WhatsApp (${r.userId}); you can only send if this person is in the phone's contacts or already has a conversation`
      : r.status === "not_on_whatsapp"
        ? `+${r.phone}: not on WhatsApp`
        : r.status === "failed"
          ? `+${r.phone}: lookup failed (${r.resultMessage ?? "unknown"})`
          : `+${r.phone}: waiting for lookup`,
  );
  return toolOk(
    [
      `Looked up ${used}/${settings.lookupDailyCap} numbers today. Newly queued: ${queued}.`,
      ...lines,
      ...(bad.length ? [`Could not read these numbers: ${bad.join(", ")}`] : []),
      "Call again with the same list to see progress.",
    ].join("\n"),
  );
}

export function registerPhoneLookupTool(server: McpServer, ctx: SendToolContext): void {
  server.registerTool(
    "lookup_phones",
    {
      description:
        "Check whether phone numbers use WhatsApp. The daemon looks up ONE number at a time with a VERY low daily cap (default 5 " +
        "a day: WhatsApp can ban a number that looks up many numbers), so at first numbers show 'waiting for lookup': call again " +
        "with the same list to see progress. A number that has WhatsApp can STILL only receive messages if the person is in the " +
        "phone's contacts or already has a conversation. cancel = drop the numbers still waiting.",
      inputSchema: {
        phones: z.array(z.string().min(1).max(40)).min(1).max(MAX_PHONES).describe("Phone numbers in any format (0..., +84..., with dots or spaces)"),
        cancel: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    safeToolHandler((a) => lookupPhonesTool(ctx, a)),
  );
}
