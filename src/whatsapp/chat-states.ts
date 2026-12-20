import type { WaChatState } from "./whatsapp-port.js";

const num = (v: unknown): number | null => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && /^-?\d+$/.test(v)) return Number(v);
  const l = v as { low?: unknown; high?: unknown } | null;
  return l && typeof l === "object" && typeof l.low === "number" ? (typeof l.high === "number" ? l.high : 0) * 2 ** 32 + (l.low >>> 0) : null;
};

/**
 * Trạng thái hội thoại từ dạng Chat / Conversation của Baileys (đợt lịch sử, chats.update): chỉ giữ trường kho dùng.
 * Đợt lịch sử: trường bằng 0 / false bị protobuf bỏ - nơi dùng hiểu thiếu là 0.
 */
export function chatStatesFromChats(chats: readonly unknown[]): WaChatState[] {
  const out: WaChatState[] = [];
  for (const c of chats) {
    const chat = c as { id?: unknown; unreadCount?: unknown; archived?: unknown; markedAsUnread?: unknown; conversationTimestamp?: unknown; lastMsgTimestamp?: unknown };
    if (typeof chat?.id !== "string") continue;
    const ts = [num(chat.lastMsgTimestamp), num(chat.conversationTimestamp)].filter((x): x is number => x !== null && x > 0);
    out.push({
      id: chat.id,
      unreadCount: num(chat.unreadCount),
      ...(typeof chat.archived === "boolean" ? { archived: chat.archived } : {}),
      ...(chat.markedAsUnread === true ? { markedAsUnread: true } : {}),
      lastMessageAt: ts.length ? Math.max(...ts) : null,
    });
  }
  return out;
}
