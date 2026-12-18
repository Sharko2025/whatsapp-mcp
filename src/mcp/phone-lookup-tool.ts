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
  if (a.cancel) return toolOk(`Đã bỏ ${cancelPendingPhoneLookups(ctx.db)} số còn chờ tra.`);
  const settings = getSendSettings(ctx.db, ctx.env);
  if (settings.lookupDailyCap === 0) return toolError("Tra số đang tắt (trần ngày = 0) - WhatsApp dễ khóa nick khi tra nhiều số. Người dùng bật trong Cài đặt gửi nếu thật sự cần.");
  const phones: string[] = [];
  const bad: string[] = [];
  for (const p of a.phones) {
    const n = normalizePhone(p);
    if (n) phones.push(n);
    else bad.push(p);
  }
  if (phones.length > MAX_PHONES) return toolError(`Mỗi lần tối đa ${MAX_PHONES} số (daemon chỉ tra ${settings.lookupDailyCap} số mỗi ngày).`);
  const queued = queuePhoneLookups(ctx.db, [...new Set(phones)], now.toISOString());
  const rows = getPhoneLookups(ctx.db, [...new Set(phones)]);
  const used = countLookupAttemptsSince(ctx.db, startOfTodayUtc(ctx.env.ARCHIVE_TIMEZONE, now));
  const lines = rows.map((r) =>
    r.status === "found"
      ? `+${r.phone}: CÓ WhatsApp (${r.userId}) - chỉ gửi được nếu người này có trong danh bạ điện thoại hoặc đã có hội thoại`
      : r.status === "not_on_whatsapp"
        ? `+${r.phone}: không dùng WhatsApp`
        : r.status === "failed"
          ? `+${r.phone}: tra lỗi (${r.resultMessage ?? "không rõ"})`
          : `+${r.phone}: đang chờ tra`,
  );
  return toolOk(
    [
      `Hôm nay đã tra ${used}/${settings.lookupDailyCap} số. Mới xếp ${queued} số.`,
      ...lines,
      ...(bad.length ? [`Không hiểu số: ${bad.join(", ")}`] : []),
      "Gọi lại với cùng danh sách để xem tiến độ.",
    ].join("\n"),
  );
}

export function registerPhoneLookupTool(server: McpServer, ctx: SendToolContext): void {
  server.registerTool(
    "lookup_phones",
    {
      description:
        "Tra số điện thoại có dùng WhatsApp không. Daemon tra TỪNG số với trần ngày RẤT thấp (mặc định 5 số/ngày - WhatsApp dễ khóa " +
        "nick khi tra nhiều số), nên lần đầu số sẽ 'đang chờ tra': gọi lại với cùng danh sách để xem tiến độ. Số có WhatsApp vẫn " +
        "CHỈ gửi được nếu người đó có trong danh bạ điện thoại hoặc đã có hội thoại. cancel = bỏ các số còn chờ.",
      inputSchema: {
        phones: z.array(z.string().min(1).max(40)).min(1).max(MAX_PHONES).describe("Số điện thoại, ghi kiểu gì cũng được (0..., +84..., có dấu chấm / cách)"),
        cancel: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    safeToolHandler((a) => lookupPhonesTool(ctx, a)),
  );
}
