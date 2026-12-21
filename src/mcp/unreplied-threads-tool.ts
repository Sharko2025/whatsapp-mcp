import { DateTime } from "luxon";
import { MCP_LANG } from "../i18n/server-text.js";
import { foldVietnameseForSearch } from "../shared/fold-vietnamese-for-search.js";
import { startOfLocalDayUtc } from "../shared/local-date-range.js";
import { listUnrepliedThreads, UNREPLIED_SCAN_LIMIT as SCAN_LIMIT, type UnrepliedThread } from "../storage/unreplied-thread-queries.js";
import type { ReadToolContext } from "./archive-read-tool-handlers.js";
import { formatLocalTime } from "./format-messages-for-model.js";
import { toolError, toolOk, type ToolResult } from "./tool-result.js";
import { wrapUntrustedContent } from "./wrap-untrusted-content.js";

/** Không nói ngày: xét tin trong chừng này ngày gần đây (nhóm phải quét dữ liệu gốc, xét quá nhiều ngày thì chậm) */
const DEFAULT_DAYS = 14;

const NOTE =
  'The archive does not know whether the user read a message on the phone: "unreplied" = after their message the user has ' +
  "not written back, answered a call or reacted. In groups only messages that mention the user (not @All) or reply to the " +
  'user\'s messages count. To see the whole exchange: read_thread with around_id = the number after "from #".';

function formatUnreplied(t: UnrepliedThread, timeZone: string): string {
  const latest = t.pending[0]!;
  const first = t.pending.at(-1)!;
  const name = t.thread.name ?? "(unknown name)";
  const at = formatLocalTime(latest.sentAt, timeZone);
  if (t.reason === "mention") {
    return `- ${name} | thread_id=${t.thread.threadId} | group | ${t.pending.length} unanswered mention(s) / reply(ies) to the user (from #${first.id}) | latest ${at}, ${latest.senderName ?? "?"}: "${latest.preview}"`;
  }
  const kind = t.thread.isFriend ? "contact" : "1-to-1 (not a contact)";
  const count = t.pending.length >= SCAN_LIMIT ? `${SCAN_LIMIT}+` : String(t.pending.length);
  const what = latest.missedCall ? `missed call at ${at}` : `latest ${at}: "${latest.preview}"`;
  return `- ${name} | thread_id=${t.thread.threadId} | ${kind} | ${count} unreplied message(s) (from #${first.id}) | ${what}`;
}

/** list_threads với unreplied_only: hội thoại đang chờ người dùng trả lời, tin chờ mới nhất trước */
export function unrepliedThreadsTool(ctx: ReadToolContext, args: { query?: string; from_date?: string; limit?: number }): ToolResult {
  const tz = ctx.env.ARCHIVE_TIMEZONE;
  const fromDate = args.from_date ?? DateTime.now().setZone(tz).minus({ days: DEFAULT_DAYS }).toISODate()!;
  const sinceIso = startOfLocalDayUtc(fromDate, tz);
  if (!sinceIso) return toolError("from_date must be YYYY-MM-DD.");
  const needle = foldVietnameseForSearch(args.query?.trim() ?? "");
  const all = listUnrepliedThreads(ctx.db, { sinceIso, lang: MCP_LANG }).filter(
    (t) => !needle || t.thread.threadId === args.query?.trim() || foldVietnameseForSearch(t.thread.name ?? "").includes(needle),
  );
  const since = `since ${DateTime.fromISO(fromDate).toFormat("dd/LL/yyyy")}`;
  if (all.length === 0) return toolOk(`No conversations are waiting for the user's reply ${since}${args.query ? ` matching "${args.query}"` : ""}.\n${NOTE}`);
  const shown = all.slice(0, args.limit ?? 30);
  const more = all.length > shown.length ? `\n${all.length - shown.length} more conversation(s): raise limit or narrow from_date.` : "";
  // Tên hội thoại và đầu tin do người khác viết nên nằm trong khối bọc
  const body = shown.map((t) => formatUnreplied(t, tz)).join("\n");
  return toolOk(
    `${all.length} conversation(s) waiting for the user's reply ${since} (${tz} time), most recent first:\n` +
      `${wrapUntrustedContent(body, "unreplied conversations")}${more}\n${NOTE}`,
  );
}
