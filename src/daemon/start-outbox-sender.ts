import type { DatabaseSync } from "node:sqlite";
import type { Logger } from "pino";
import type { AppEnv } from "../config/env-schema.js";
import { OutboxSender } from "../outbox/outbox-sender-loop.js";
import { mimeForSending } from "../shared/safe-mime-from-file-name.js";
import type { OutboxItem } from "../storage/outbox-store.js";
import { mentionTextForWhatsApp, rawMessageOf, stylesToWhatsAppMarkup } from "../whatsapp/outbox-whatsapp-content.js";
import type { WhatsAppConnection } from "../whatsapp/whatsapp-port.js";
import { outboxT } from "../i18n/server-text.js";

/**
 * Vòng gửi của daemon nối với WhatsApp: tin chữ (nhắc tên, trả lời, định dạng), tin kèm file, chuyển tiếp nguyên tin,
 * "đang soạn". Trả hàm dừng.
 */
export function startOutboxSender(d: {
  conn: WhatsAppConnection;
  db: DatabaseSync;
  env: AppEnv;
  log: Logger;
  isListenerConnected: () => boolean;
  isReadOnly: () => boolean;
}): () => void {
  const { conn, db } = d;
  const quotedOf = (replyTo: OutboxItem["replyTo"]) => (replyTo ? (rawMessageOf(db, replyTo.msgId) ?? undefined) : undefined);
  const textOf = (text: string, mentions: OutboxItem["mentions"], styles: OutboxItem["styles"]) => {
    // Định dạng trước (vị trí theo chữ gốc), rồi mới đổi "@Tên" -> "@<số>"; định dạng chạm chỗ nhắc tên thì bỏ dấu ở đó
    const m = mentionTextForWhatsApp(mentions.length ? text : stylesToWhatsAppMarkup(text, styles), mentions);
    return m;
  };
  const sender = new OutboxSender({
    db,
    env: d.env,
    log: d.log.child({ part: "sender" }),
    isListenerConnected: d.isListenerConnected,
    isReadOnly: d.isReadOnly,
    sendText: async (threadId, _type, text, mentions, replyTo, styles) => {
      const m = textOf(text, mentions, styles);
      const r = await conn.sendText({ jid: threadId, text: m.text, mentions: m.jids, quoted: quotedOf(replyTo) });
      return { msgId: r.msgId };
    },
    // File theo thứ tự như gửi tay, rồi chữ SAU CÙNG (nhắc tên + trả lời đi cùng phần chữ; không có chữ thì trả lời đi
    // cùng file đầu)
    sendFiles: async (item) => {
      let last: string | null = null;
      const hasText = item.text.trim().length > 0;
      for (const [i, f] of item.files.entries()) {
        const mime = mimeForSending(f.name);
        const kind = f.kind === "image" ? "image" : f.kind === "video" ? "video" : "document";
        const r = await conn.sendMedia({ jid: item.threadId, kind, filePath: f.path, fileName: f.name, mime, quoted: !hasText && i === 0 ? quotedOf(item.replyTo) : undefined });
        last = r.msgId ?? last;
      }
      if (hasText) {
        const m = textOf(item.text, item.mentions, item.styles);
        last = (await conn.sendText({ jid: item.threadId, text: m.text, mentions: m.jids, quoted: quotedOf(item.replyTo) })).msgId ?? last;
      }
      return { msgId: last };
    },
    forward: async (item) => {
      const row = db.prepare("SELECT msg_id FROM messages WHERE id = ?").get(item.forwardOf) as { msg_id: string } | undefined;
      const raw = row ? rawMessageOf(db, row.msg_id) : null;
      if (!raw) throw new Error(outboxT().t("forwardSourceGone", { id: item.forwardOf ?? "?" }));
      return { msgId: (await conn.forward(item.threadId, raw)).msgId };
    },
    sendTyping: async (threadId) => {
      await conn.sendPresence(threadId, "composing");
    },
  });
  sender.start();
  return () => sender.stop();
}
