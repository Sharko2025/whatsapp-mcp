import type { DatabaseSync } from "node:sqlite";
import { withMentionNames, type Mention } from "../archive/mention-names.js";
import type { MessageRow } from "./message-row-mapping.js";
import type { TextStyleSpan } from "./message-text-styles.js";

/** Chữ đã bỏ dấu định dạng, các đoạn định dạng và chỗ nhắc tên (vị trí theo chữ đó) */
export type MentionSource = { text: string; spans: TextStyleSpan[]; mentions: Mention[] };

/**
 * Tin có nhắc tên: dựng lại chữ để hiện như app WhatsApp - chỗ "@<số>" tô xanh, đổi sang tên đang hiện cho người đó
 * (tên trong danh bạ điện thoại, không có thì tên họ tự đặt). Người chưa có trong danh bạ giữ "@<số>".
 * Tin có thẻ link: nhắc tên nằm trong chữ của tin (`link.text`).
 */
export function applyMentionNames(db: DatabaseSync, messages: MessageRow[], sourceOf: (m: MessageRow) => MentionSource | undefined): void {
  const stmt = db.prepare("SELECT COALESCE(alias, display_name) AS name FROM contacts WHERE user_id = ?");
  const cache = new Map<string, string | null>();
  const nameOf = (uid: string) => {
    if (!cache.has(uid)) cache.set(uid, (stmt.get(uid) as { name: string | null } | undefined)?.name ?? null);
    return cache.get(uid) ?? null;
  };
  for (const m of messages) {
    const src = sourceOf(m);
    if (!src || m.msgType === "group_event") continue;
    const named = withMentionNames(src.text, src.spans, src.mentions, nameOf);
    if (m.link) m.link = { ...m.link, text: named.text, textStyles: named.spans };
    m.text = named.text;
    m.textStyles = named.spans;
  }
}
