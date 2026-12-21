import { MCP_LANG } from "../i18n/server-text.js";
import { localizeStoredText } from "../i18n/stored-text.js";
import { READ_ONLY_ERROR } from "../outbox/enqueue-outbox-request.js";
import { reactToArchivedMessage } from "../outbox/request-message-reaction.js";
import { daemonSendReadiness } from "../storage/daemon-liveness.js";
import type { SendToolContext } from "./outbox-send-tool-handlers.js";
import { toolError, toolOk, type ToolResult } from "./tool-result.js";

/** 6 cảm xúc nhanh của WhatsApp (khớp QUICK_REACTIONS); `remove` = gỡ cảm xúc của mình */
export const REACTION_CODES = {
  like: "👍",
  heart: "❤️",
  haha: "😂",
  wow: "😮",
  sad: "😢",
  thanks: "🙏",
  remove: "",
} as const;
export type ReactionName = keyof typeof REACTION_CODES;
const EMOJI: Record<ReactionName, string> = { ...REACTION_CODES, remove: "(reaction removed)" };
const DEFAULT_WAIT_MS = 15_000;

/**
 * Lệnh `react_to_message`: thả cảm xúc vào một tin như bấm trên WhatsApp, khi người dùng bảo. Đi đúng đường của nút Thích trên
 * dashboard: ghi yêu cầu, daemon thả bằng phiên đang chạy, tool chờ kết quả thật.
 */
export async function reactToMessageTool(ctx: SendToolContext, args: { message_id: number; reaction: ReactionName }): Promise<ToolResult> {
  if (ctx.readOnly) return toolError(READ_ONLY_ERROR);
  const now = ctx.now ?? (() => new Date());
  const readiness = daemonSendReadiness(ctx.db, now().getTime(), MCP_LANG);
  if (!readiness.ready) return toolError(`Can't react yet: ${readiness.reason}`);
  const r = await reactToArchivedMessage(ctx.db, args.message_id, REACTION_CODES[args.reaction], {
    waitMs: ctx.waitTimeoutMs ?? DEFAULT_WAIT_MS,
    now,
    sleep: ctx.sleep,
    lang: MCP_LANG,
  });
  if (!r.ok) return toolError(`Could not react to message #${args.message_id}: ${localizeStoredText(r.error, MCP_LANG)}`);
  return toolOk(args.reaction === "remove" ? `Removed the reaction from message #${args.message_id}.` : `Reacted ${EMOJI[args.reaction]} to message #${args.message_id}.`);
}
