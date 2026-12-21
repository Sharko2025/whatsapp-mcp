import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { AppEnv } from "../config/env-schema.js";
import { MCP_LANG } from "../i18n/server-text.js";
import { localizeStoredText } from "../i18n/stored-text.js";
import { startOfLocalDayUtc, startOfNextLocalDayUtc } from "../shared/local-date-range.js";
import { getAttachment } from "../storage/attachment-queue-store.js";
import { findThread, listThreads, readThread, searchMessages } from "../storage/message-read-queries.js";
import { readThreadAfter, readThreadAround } from "../storage/message-window-queries.js";
import { formatLocalTime, formatMessages, formatThread } from "./format-messages-for-model.js";
import { toolError, toolOk, type ToolResult } from "./tool-result.js";
import { wrapUntrustedContent } from "./wrap-untrusted-content.js";

/** Handler THUẦN của các tool đọc: nhận db + env + tham số đã validate, trả ToolResult */
/** `accountId`: thư mục nick đang dùng. Bản chạy thật đọc lại mỗi lần (xem active-account-tool-context.ts) */
export type ReadToolContext = { db: DatabaseSync; env: AppEnv; mediaRoot: string; accountId: string };

/**
 * Nhắc cách trả lời (trích dẫn) ngay trong KẾT QUẢ đọc: phiên Claude chạy nhiều ngày giữ mô tả lệnh gửi nạp từ trước khi có
 * `reply_to` (và cả kết luận cũ "không trả lời được"); kết quả đọc thì luôn mới nên phiên cũ vẫn thấy.
 */
const REPLY_HINT = "To reply to (quote) a message like tapping Reply in WhatsApp: send_message or send_file with reply_to = that message's # number.";

export function listThreadsTool(ctx: ReadToolContext, args: { query?: string; limit?: number }): ToolResult {
  const threads = listThreads(ctx.db, { query: args.query, limit: args.limit ?? 30 });
  if (threads.length === 0) {
    return toolOk(args.query ? `No conversations match "${args.query}".` : "The archive has no conversations yet.");
  }
  const body = threads.map((t) => formatThread(t, ctx.env.ARCHIVE_TIMEZONE)).join("\n");
  // Tên hội thoại/nhóm do người khác đặt nên cũng bọc như nội dung tin
  return toolOk(`${threads.length} conversation(s):\n${wrapUntrustedContent(body, "conversation list")}`);
}

/**
 * Đọc tin một hội thoại: mặc định trang mới nhất; `before_id` lùi về tin cũ hơn, `after_id` tới tin mới hơn, `around_id` đoạn
 * quanh một tin (vd tin vừa tìm ra, tin được trả lời) - chỉ dùng MỘT trong ba.
 */
export function readThreadTool(
  ctx: ReadToolContext,
  args: { thread_id: string; before_id?: number; after_id?: number; around_id?: number; limit?: number },
): ToolResult {
  const thread = findThread(ctx.db, args.thread_id);
  if (!thread) return toolError(`Conversation thread_id=${args.thread_id} is not in the archive. Use list_threads to get the right id.`);
  if ([args.before_id, args.after_id, args.around_id].filter((x) => x !== undefined).length > 1) {
    return toolError("Use only one of before_id, after_id, around_id per call.");
  }
  const ref = { threadId: thread.threadId, threadType: thread.threadType, limit: args.limit ?? 50, lang: MCP_LANG };
  const messages =
    args.around_id !== undefined
      ? readThreadAround(ctx.db, { ...ref, messageId: args.around_id })
      : args.after_id !== undefined
        ? readThreadAfter(ctx.db, { ...ref, afterId: args.after_id })
        : readThread(ctx.db, { ...ref, beforeId: args.before_id });
  if (messages === null) return toolError(`Message #${args.around_id} is not in conversation thread_id=${args.thread_id}.`);
  if (messages.length === 0) return toolOk(args.after_id !== undefined ? "There are no newer messages." : "There are no older messages in this conversation.");
  const tz = ctx.env.ARCHIVE_TIMEZONE;
  const header = `Conversation thread_id=${thread.threadId} (${thread.threadType}), ${messages.length} message(s), times in ${tz}.`;
  // Tên hội thoại do người khác đặt nên nằm TRONG khối bọc, cùng nội dung tin
  const body = `Conversation name: ${thread.name ?? "(unknown name)"}\n${formatMessages(messages, tz)}`;
  const more = `Older messages: before_id=${messages[0]!.id}. Newer messages: after_id=${messages.at(-1)!.id}.`;
  return toolOk([header, wrapUntrustedContent(body, `conversation ${args.thread_id}`), more, REPLY_HINT].join("\n"));
}

/** Tìm tin: theo chữ (không dấu), người gửi, chỉ tin có file (tìm theo tên file), hội thoại, khoảng ngày - cần ít nhất một điều kiện */
export function searchMessagesTool(
  ctx: ReadToolContext,
  args: { query?: string; thread_id?: string; sender_id?: string; files_only?: boolean; from_date?: string; to_date?: string; limit?: number },
): ToolResult {
  const tz = ctx.env.ARCHIVE_TIMEZONE;
  const fromIso = args.from_date ? startOfLocalDayUtc(args.from_date, tz) : undefined;
  const toIso = args.to_date ? startOfNextLocalDayUtc(args.to_date, tz) : undefined;
  if (fromIso === null || toIso === null) return toolError("from_date / to_date must be YYYY-MM-DD.");
  if (!args.query?.trim() && !args.sender_id && !fromIso && !toIso) {
    return toolError("Give at least one condition: query, sender_id, or from_date / to_date.");
  }
  const results = searchMessages(ctx.db, {
    query: args.query,
    threadId: args.thread_id,
    senderId: args.sender_id,
    files: args.files_only ? "only" : undefined,
    fromIso,
    toIso,
    limit: args.limit ?? 20,
    lang: MCP_LANG,
  });
  if (results.length === 0) return toolOk(`No messages match${args.query ? ` "${args.query}"` : ""} (the search is accent-insensitive).`);
  const lines = results.map((m) => `(thread_id=${m.threadId})\n${formatMessages([m], tz)}`).join("\n");
  return toolOk(`${results.length} matching message(s), newest first:\n${wrapUntrustedContent(lines, `search "${args.query ?? ""}"`)}\n${REPLY_HINT}`);
}

export function getAttachmentTool(ctx: ReadToolContext, args: { attachment_id: number }): ToolResult {
  const a = getAttachment(ctx.db, args.attachment_id);
  if (!a) return toolError(`There is no attachment #${args.attachment_id}.`);
  const lines = [
    `Attachment #${a.id}: ${a.kind}${a.file_name ? ` "${a.file_name}"` : ""}, status ${a.status}.`,
    `Belongs to message ${messageNumber(ctx, String(a.msg_id))} (thread_id=${a.thread_id}, sent ${formatLocalTime(String(a.sent_at), ctx.env.ARCHIVE_TIMEZONE)}).`,
  ];
  if (a.status === "done" && a.local_path) {
    lines.push(`File on this computer: ${path.join(ctx.mediaRoot, String(a.local_path))}`);
    lines.push(`Size ${a.size_bytes} bytes, type ${a.mime ?? "unknown"}, sha256 ${a.sha256}.`);
  } else if (a.last_error) {
    lines.push(`Last error: ${localizeStoredText(String(a.last_error), MCP_LANG)}`);
  }
  // Tên file do người gửi đặt nên bọc như mọi nội dung khác
  return toolOk(wrapUntrustedContent(lines.join("\n"), `attachment #${args.attachment_id}`));
}

/** Số tin trong kho (#N, dùng cho reply_to / around_id) theo mã tin WhatsApp */
function messageNumber(ctx: ReadToolContext, msgId: string): string {
  const row = ctx.db.prepare("SELECT id FROM messages WHERE msg_id = ?").get(msgId) as { id: number } | undefined;
  return row ? `#${row.id}` : `WhatsApp ID ${msgId}`;
}
