import type { DatabaseSync } from "node:sqlite";
import { getReactionRequest, markReactionFailed, requestReaction } from "../storage/reaction-request-store.js";
import { QUICK_REACTIONS } from "./reaction-sender-loop.js";

/**
 * Thả cảm xúc vào một tin trong kho, dùng CHUNG cho dashboard (nút Thích / thanh cảm xúc) và MCP (`react_to_message`):
 * kiểm tin, ghi yêu cầu cho daemon (nơi duy nhất gọi WhatsApp), chờ daemon làm xong. Quá giờ chờ thì bỏ yêu cầu để không
 * thả muộn. `icon` = một trong 6 cảm xúc nhanh, hoặc chuỗi rỗng để gỡ cảm xúc của mình.
 */
const POLL_MS = 150;
const ICONS = new Set<string>([...QUICK_REACTIONS, ""]);

type Row = { msg_id: string; cli_msg_id: string | null; thread_id: string; thread_type: "user" | "group"; msg_type: string; recalled_at: string | null; source: string };

/** Lý do không thả được (null = được) */
function problemOf(row: Row | undefined): string | null {
  if (!row) return "Tin này không có trong kho.";
  if (row.recalled_at) return "Tin đã bị xóa với mọi người.";
  if (row.msg_type === "group_event" || row.msg_type === "system") return "Không thả cảm xúc vào thông báo.";
  // Tin nhập từ WhatsApp Desktop / file xuất đoạn chat không có khóa tin gốc
  if (row.source === "import") return "Tin nhập từ máy không có mã WhatsApp để thả cảm xúc.";
  return null;
}

export type ReactionOutcome = { ok: true } | { ok: false; error: string; timedOut?: boolean };

export async function reactToArchivedMessage(
  db: DatabaseSync,
  messageId: number,
  icon: string,
  o: { waitMs: number; now?: () => Date; sleep?: (ms: number) => Promise<void> },
): Promise<ReactionOutcome> {
  if (!ICONS.has(icon)) return { ok: false, error: "Cảm xúc không hợp lệ." };
  const row = db
    .prepare("SELECT msg_id, cli_msg_id, thread_id, thread_type, msg_type, recalled_at, source FROM messages WHERE id = ?")
    .get(messageId) as Row | undefined;
  const problem = problemOf(row);
  if (problem || !row) return { ok: false, error: problem ?? "Tin này không có trong kho." };

  const now = (o.now ?? (() => new Date()))();
  const id = requestReaction(
    db,
    { msgId: row.msg_id, cliMsgId: row.cli_msg_id, threadId: row.thread_id, threadType: row.thread_type, icon },
    now.toISOString(),
  );
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((res) => setTimeout(res, ms)));
  const deadline = Date.now() + o.waitMs;
  for (;;) {
    const r = getReactionRequest(db, id);
    if (r?.doneAt) return { ok: true };
    if (r?.error) return { ok: false, error: r.error };
    if (Date.now() >= deadline) break;
    await sleep(POLL_MS);
  }
  if (markReactionFailed(db, id, "Hết giờ chờ daemon")) {
    return { ok: false, timedOut: true, error: "Daemon chưa thả kịp (có thể đang mất kết nối WhatsApp) - đã bỏ, thử lại sau." };
  }
  return getReactionRequest(db, id)?.doneAt ? { ok: true } : { ok: false, error: getReactionRequest(db, id)?.error ?? "Không rõ kết quả." };
}
