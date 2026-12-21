import { DateTime } from "luxon";
import type { AttachmentRow, MessageRow, ThreadSummary } from "../storage/message-read-queries.js";
import { textWithListMarkers } from "./format-rich-text-for-model.js";

/** Định dạng dữ liệu kho thành chữ gọn cho model đọc. Module thuần. */

export function formatLocalTime(iso: string | null, timeZone: string): string {
  if (!iso) return "?";
  const dt = DateTime.fromISO(iso, { zone: "utc" }).setZone(timeZone);
  return dt.isValid ? dt.toFormat("dd/LL/yyyy HH:mm") : iso;
}

const ATTACHMENT_STATUS_TEXT: Record<string, string> = {
  pending: "waiting to download",
  downloading: "downloading",
  done: "downloaded",
  failed: "download failed",
  expired: "expired on WhatsApp's servers, not downloaded",
  too_large: "too large, not downloaded",
  blocked_host: "unknown host, not downloaded",
  removed: "the user deleted the file from the archive (the message is kept)",
};

function formatAttachment(a: AttachmentRow): string {
  const name = a.fileName ? ` "${a.fileName}"` : "";
  const status = ATTACHMENT_STATUS_TEXT[a.status] ?? a.status;
  return `  - attachment #${a.id} ${a.kind}${name}: ${status}`;
}

/** Tin trả lời: số tin gốc trong kho (dùng được cho reply_to / around_id) + đầu tin gốc để hiểu ngữ cảnh */
function quoteFlag(m: MessageRow): string {
  const snippet = m.quote?.text ? ` "${m.quote.text.replace(/\s+/g, " ").trim().slice(0, 60)}"` : "";
  return m.quote?.id ? `replying to #${m.quote.id}${snippet}` : `replying to a message not in the archive${snippet}`;
}

function formatReactions(m: MessageRow): string[] {
  if (m.reactions.length === 0) return [];
  return [`  - reactions: ${m.reactions.map((r) => `${r.emoji ?? r.icon} x${r.count} (${r.names.join(", ")})`).join("; ")}`];
}

export function formatMessage(m: MessageRow, timeZone: string): string {
  // Sự kiện nhóm ("X đã thêm Y vào nhóm") đã là câu đầy đủ, không gắn người gửi
  if (m.msgType === "group_event") return `[#${m.id} ${formatLocalTime(m.sentAt, timeZone)}] (group notice) ${m.text}`;
  // Tin bình chọn ("X tham gia cuộc bình chọn: <câu hỏi>") cũng là câu đầy đủ; kết quả xem trên dashboard (nút Xem)
  if (m.msgType === "poll") return `[#${m.id} ${formatLocalTime(m.sentAt, timeZone)}] (poll) ${m.text}`;
  const who = m.isSelf ? "Me" : `${m.senderName ?? "?"} (${m.senderId})`;
  const flags = [
    m.recalledAt ? "DELETED FOR EVERYONE" : null,
    m.quoteMsgId ? quoteFlag(m) : null,
    m.source !== "live" ? `source: ${m.source}` : null,
  ].filter(Boolean);
  const head = `[#${m.id} ${formatLocalTime(m.sentAt, timeZone)}] ${who}${flags.length ? ` (${flags.join(", ")})` : ""}:`;
  // Tin có danh sách / thụt lề trong textStyles: thêm lại "- " / "1. " (tin WhatsApp giữ sẵn dấu trong chữ)
  const text = m.text ? textWithListMarkers(m.text, m.textStyles ?? []) : "";
  const body = text ? ` ${text}` : "";
  return [head + body, ...m.attachments.map(formatAttachment), ...formatReactions(m)].join("\n");
}

export function formatMessages(messages: MessageRow[], timeZone: string): string {
  return messages.map((m) => formatMessage(m, timeZone)).join("\n");
}

export function formatThread(t: ThreadSummary, timeZone: string): string {
  const kind = t.threadType === "group" ? "group" : t.isFriend ? "contact" : "1-to-1";
  return `- ${t.name ?? "(unknown name)"} | thread_id=${t.threadId} | ${kind} | ${t.messageCount} message(s) | latest ${formatLocalTime(t.lastMessageAt, timeZone)}`;
}
