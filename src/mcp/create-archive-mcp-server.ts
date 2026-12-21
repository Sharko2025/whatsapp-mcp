import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getAttachmentTool, listThreadsTool, readThreadTool, searchMessagesTool, type ReadToolContext } from "./archive-read-tool-handlers.js";
import { syncStatusTool } from "./archive-sync-status-tool.js";
import { listGroupMembersTool } from "./group-members-tool.js";
import { registerSendTools } from "./register-send-tools.js";
import { safeToolHandler } from "./tool-result.js";
import { unrepliedThreadsTool } from "./unreplied-threads-tool.js";

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;
const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Date YYYY-MM-DD in the archive's time zone");

/**
 * MCP server của kho: nhóm ĐỌC (ở đây) + nhóm GỬI (`register-send-tools.ts`).
 * Không có tool nào chạm kill switch hay cài đặt gửi - việc đó chỉ người dùng
 * làm trên dashboard.
 */
export function createArchiveMcpServer(ctx: ReadToolContext & { readonly readOnly: boolean; readonly outboxFilesDir?: string }): McpServer {
  const server = new McpServer({ name: "wa-mcp", title: "Pebsteel WhatsApp MCP", version: "0.1.0" });

  server.registerTool(
    "list_threads",
    {
      description:
        "List the WhatsApp conversations in the archive (newest first). Filter by name (accent-insensitive) or an exact thread_id. " +
        "unreplied_only=true: only conversations WAITING for the user's reply (questions like 'anything I haven't answered?'): " +
        "1-to-1 chats whose last message is from the other person, and groups with messages that mention or reply to the user " +
        "and that the user hasn't answered; includes the number of waiting messages and a preview. Looks at messages from " +
        "from_date (default: the last 14 days).",
      inputSchema: {
        query: z.string().max(200).optional(),
        limit: z.number().int().min(1).max(200).optional(),
        unreplied_only: z.boolean().optional(),
        from_date: dateField.optional().describe("Only with unreplied_only: look at messages from this date (YYYY-MM-DD, archive time zone)"),
      },
      annotations: READ_ONLY,
    },
    safeToolHandler(({ unreplied_only, from_date, ...a }) => (unreplied_only ? unrepliedThreadsTool(ctx, { ...a, from_date }) : listThreadsTool(ctx, a))),
  );

  server.registerTool(
    "read_thread",
    {
      description:
        "Read a conversation's messages in time order (default: the newest page). Each message has a number #N (used by reply_to, " +
        "react_to_message and around_id). Use at most ONE of: before_id (older messages), after_id (newer messages), around_id " +
        "(the messages around one message, e.g. a search hit).",
      inputSchema: {
        thread_id: z.string().min(1).max(64),
        before_id: z.number().int().positive().optional(),
        after_id: z.number().int().positive().optional(),
        around_id: z.number().int().positive().optional(),
        limit: z.number().int().min(1).max(200).optional(),
      },
      annotations: READ_ONLY,
    },
    safeToolHandler((a) => readThreadTool(ctx, a)),
  );

  server.registerTool(
    "search_messages",
    {
      description:
        "Search the archive (accent-insensitive; every word must appear; for joined tokens such as emails, links, phone numbers " +
        "or dates like 13/10 the parts must be adjacent). Filter by conversation, sender (sender_id = the number in brackets " +
        "after the name in read_thread), date range, or only messages with files (files_only: matches file names). Needs at " +
        "least a query, a sender_id or a date.",
      inputSchema: {
        query: z.string().min(1).max(200).optional(),
        thread_id: z.string().max(64).optional(),
        sender_id: z.string().regex(/^\d+$/).max(32).optional(),
        files_only: z.boolean().optional(),
        from_date: dateField.optional(),
        to_date: dateField.optional(),
        limit: z.number().int().min(1).max(100).optional(),
      },
      annotations: READ_ONLY,
    },
    safeToolHandler((a) => searchMessagesTool(ctx, a)),
  );

  server.registerTool(
    "list_group_members",
    {
      description:
        "Members of a GROUP (name + user_id), filtered by name (accent-insensitive): to mention (@) someone who hasn't written " +
        "in the group yet, or to see who is in it.",
      inputSchema: {
        thread_id: z.string().min(1).max(64),
        query: z.string().max(100).optional(),
        limit: z.number().int().min(1).max(500).optional(),
      },
      annotations: READ_ONLY,
    },
    safeToolHandler((a) => listGroupMembersTool(ctx, a)),
  );

  server.registerTool(
    "get_attachment",
    {
      description: "Details of one attachment (photo / file / video / voice message) and the path of the downloaded file on this computer.",
      inputSchema: { attachment_id: z.number().int().positive() },
      annotations: READ_ONLY,
    },
    safeToolHandler((a) => getAttachmentTool(ctx, a)),
  );

  server.registerTool(
    "sync_status",
    {
      description:
        "How much the archive covers: message counts, the periods when the listener was NOT listening (each marked as fully " +
        "backfilled by the phone or possibly missing messages), media, and sending status. Call it before claiming 'there are no " +
        "messages'; only say 'messages may be missing' for periods marked as possibly missing or unknown.",
      inputSchema: {},
      annotations: READ_ONLY,
    },
    safeToolHandler(() => syncStatusTool(ctx)),
  );

  // Truyền nguyên ngữ cảnh (không chép `db` ra): bản chạy thật đọc nick đang dùng mỗi lần gọi
  registerSendTools(server, ctx);
  return server;
}
