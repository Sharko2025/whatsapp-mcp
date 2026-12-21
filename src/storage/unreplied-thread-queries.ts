import type { DatabaseSync } from "node:sqlite";
import { parseExtras, type CallInfo } from "../archive/message-extras.js";
import { parseWhatsAppFormatting } from "../archive/whatsapp-text-format.js";
import { archiveDisplayT } from "../i18n/server-text.js";
import type { Lang } from "../shared/i18n/lang.js";
import { localizeGeneratedText } from "../i18n/generated-message-text.js";
import { kindLabel } from "./message-quote-preview.js";
import { reactionSummaries } from "./message-reaction-store.js";
import { myDocumentsThreadId } from "./my-documents-deletion-store.js";
import { findThread, type ThreadSummary } from "./thread-list-queries.js";
import { getMeta } from "./thread-directory-store.js";

/**
 * Hội thoại đang chờ mình trả lời (câu "có tin nào tôi chưa rep không"). Kho KHÔNG biết mình đã đọc tin trên điện thoại hay
 * chưa (không lưu trạng thái đã xem), nên "chưa trả lời" = sau tin của người kia mình chưa phản hồi:
 * - 1-1: tin cuối là của người kia, bỏ qua thứ không phải lời người nhắn (thông báo hệ thống) và tin đã xóa với mọi
 *   người. Mình nhắn lại, nghe máy (cuộc gọi không nhỡ) hoặc thả cảm xúc vào tin cuối của họ đều tính là đã phản hồi;
 *   cuộc gọi nhỡ thì chưa.
 * - Nhóm: chỉ tin NHẮC TÊN mình hoặc TRẢ LỜI tin của mình, gửi sau lần cuối mình nhắn trong nhóm và mình chưa thả cảm xúc. Nhóm ai cũng nhắn nên "tin cuối không phải của mình" gần như luôn đúng, không dùng được.
 */

export type PendingMessage = { id: number; msgId: string; senderName: string | null; sentAt: string; preview: string; missedCall: boolean };

export type UnrepliedThread = {
  thread: ThreadSummary;
  /** direct: hội thoại 1-1; mention: nhóm có tin nhắc tên / trả lời mình */
  reason: "direct" | "mention";
  /** Tin chưa trả lời, MỚI nhất trước (1-1: tối đa trong SCAN_LIMIT tin gần nhất) */
  pending: PendingMessage[];
};

// Không phải lời người nhắn: thông báo nhóm, tin hệ thống của WhatsApp
const NOT_CONVERSATION = ["group_event", "system", "protocol"];
export const NOT_CONVERSATION_SQL = NOT_CONVERSATION.map((t) => `'${t}'`).join(", ");
/** 1-1: chỉ xét chừng này tin gần nhất - đủ số này thì số tin chờ có thể còn nhiều hơn */
export const UNREPLIED_SCAN_LIMIT = 50;
const SCAN_LIMIT = UNREPLIED_SCAN_LIMIT;
/** Đầu tin của tin không có chữ: nhãn loại tin như ô trích dẫn ("[Photo]"), theo ngôn ngữ người đọc */
function mediaLabel(msgType: string, lang: Lang): string {
  if (msgType === "view_once") return archiveDisplayT(lang).t("previewViewOnce");
  return kindLabel(msgType, lang) ?? `[${msgType}]`;
}

const COLS = `m.id, m.msg_id, m.thread_id, m.is_self, m.msg_type, m.text, m.sent_at, m.extras_json,
  COALESCE((SELECT alias FROM contacts c WHERE c.user_id = m.sender_id), m.sender_name,
    (SELECT display_name FROM contacts c WHERE c.user_id = m.sender_id)) AS sender_name`;

type Row = Record<string, unknown>;

function callOf(r: Row): CallInfo | null {
  return r.msg_type === "call" ? (parseExtras(r.extras_json).call ?? null) : null;
}

function toPending(r: Row, call: CallInfo | null, lang: Lang): PendingMessage {
  const text = parseWhatsAppFormatting(localizeGeneratedText(String(r.msg_type), String(r.text ?? ""), lang)).text.replace(/\s+/g, " ").trim();
  return {
    id: Number(r.id),
    msgId: String(r.msg_id),
    senderName: (r.sender_name as string | null) ?? null,
    sentAt: String(r.sent_at),
    // Cắt theo ký tự thật (Array.from), không cắt đôi emoji
    preview: Array.from(text || mediaLabel(String(r.msg_type), lang)).slice(0, 120).join(""),
    missedCall: call?.missedIncoming ?? false,
  };
}

/** 1-1: các tin người kia gửi kể từ lần cuối mình phản hồi */
function directPending(db: DatabaseSync, sinceIso: string, lang: Lang): Array<{ threadId: string; pending: PendingMessage[] }> {
  const skip = myDocumentsThreadId(db);
  const threads = db
    .prepare("SELECT thread_id FROM threads WHERE thread_type = 'user' AND last_message_at >= ? ORDER BY last_message_at DESC")
    .all(sinceIso) as Array<{ thread_id: string }>;
  const recent = db.prepare(
    `SELECT ${COLS} FROM messages m WHERE m.thread_id = ? AND m.thread_type = 'user' AND m.recalled_at IS NULL
       AND m.msg_type NOT IN (${NOT_CONVERSATION_SQL}) ORDER BY m.sent_at DESC, m.id DESC LIMIT ${SCAN_LIMIT}`,
  );
  const out: Array<{ threadId: string; pending: PendingMessage[] }> = [];
  for (const { thread_id: threadId } of threads) {
    if (threadId === skip) continue;
    const pending: PendingMessage[] = [];
    for (const r of recent.all(threadId) as Row[]) {
      const call = callOf(r);
      if (r.is_self === 1 || (call && !call.missedIncoming)) break;
      pending.push(toPending(r, call, lang));
    }
    // Tin cũ của họ còn treo nhưng gần đây chỉ có tin hệ thống: ngoài khoảng đang hỏi
    if (pending.length > 0 && pending[0]!.sentAt >= sinceIso) out.push({ threadId, pending });
  }
  return out;
}

/** Nhóm: tin nhắc tên mình hoặc trả lời tin của mình, sau lần cuối mình nhắn trong nhóm */
function mentionPending(db: DatabaseSync, sinceIso: string, selfUid: string, lang: Lang): Array<{ threadId: string; pending: PendingMessage[] }> {
  // Lọc thô bằng mã của mình trong extras (dùng chỉ mục theo giờ), rồi đọc JSON để chắc là nhắc / trả lời mình
  const rows = db
    .prepare(
      `SELECT ${COLS}
       FROM messages m WHERE m.thread_type = 'group' AND m.sent_at >= ? AND m.is_self = 0 AND m.recalled_at IS NULL
         AND instr(m.extras_json, ?) > 0 ORDER BY m.sent_at DESC, m.id DESC`,
    )
    .all(sinceIso, selfUid) as Row[];
  const byThread = new Map<string, Row[]>();
  for (const r of rows) {
    const extras = parseExtras(r.extras_json);
    const mentioned = (extras.mentions ?? []).includes(selfUid);
    if (!mentioned && extras.quote?.senderId !== selfUid) continue;
    const list = byThread.get(String(r.thread_id)) ?? [];
    list.push(r);
    byThread.set(String(r.thread_id), list);
  }
  const mine = db.prepare(
    "SELECT MAX(sent_at) AS t FROM messages WHERE thread_id = ? AND thread_type = 'group' AND is_self = 1 AND sent_at >= ?",
  );
  const out: Array<{ threadId: string; pending: PendingMessage[] }> = [];
  for (const [threadId, list] of byThread) {
    const myLast = (mine.get(threadId, String(list.at(-1)!.sent_at)) as { t: string | null }).t;
    const pending = list.filter((r) => myLast === null || String(r.sent_at) > myLast).map((r) => toPending(r, null, lang));
    if (pending.length > 0) out.push({ threadId, pending });
  }
  return out;
}

/** Hội thoại chờ mình trả lời có tin từ `sinceIso`, tin chờ mới nhất trước. `lang`: nhãn đầu tin không chữ (MCP: tiếng Anh) */
export function listUnrepliedThreads(db: DatabaseSync, opts: { sinceIso: string; lang: Lang }): UnrepliedThread[] {
  const selfUid = getMeta(db, "self_uid");
  const direct = directPending(db, opts.sinceIso, opts.lang).map((x) => ({ ...x, reason: "direct" as const }));
  const groups = selfUid ? mentionPending(db, opts.sinceIso, selfUid, opts.lang).map((x) => ({ ...x, reason: "mention" as const })) : [];

  // Đã thả cảm xúc = đã phản hồi: 1-1 xét tin cuối của họ, nhóm xét từng tin nhắc mình
  const ids = [...direct.map((x) => x.pending[0]!.msgId), ...groups.flatMap((x) => x.pending.map((p) => p.msgId))];
  const reactions = reactionSummaries(db, ids, selfUid, opts.lang);
  const reacted = (p: PendingMessage) => (reactions.get(p.msgId) ?? []).some((s) => s.mine);

  const out: UnrepliedThread[] = [];
  for (const x of direct) {
    if (reacted(x.pending[0]!)) continue;
    const thread = findThread(db, x.threadId);
    if (thread) out.push({ thread, reason: x.reason, pending: x.pending });
  }
  for (const x of groups) {
    const pending = x.pending.filter((p) => !reacted(p));
    const thread = pending.length > 0 ? findThread(db, x.threadId) : null;
    if (thread) out.push({ thread, reason: x.reason, pending });
  }
  return out.sort((a, b) => (a.pending[0]!.sentAt < b.pending[0]!.sentAt ? 1 : -1));
}
