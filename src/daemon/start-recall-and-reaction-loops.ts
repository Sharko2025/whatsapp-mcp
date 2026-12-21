import type { DatabaseSync } from "node:sqlite";
import type { Logger } from "pino";
import { OutboxRecaller } from "../outbox/outbox-recall-loop.js";
import { ReactionSender } from "../outbox/reaction-sender-loop.js";
import { whatsappKeyOf } from "../whatsapp/outbox-whatsapp-content.js";
import type { WhatsAppConnection } from "../whatsapp/whatsapp-port.js";
import { outboxT } from "../i18n/server-text.js";

/**
 * Hai vòng nhỏ trong daemon làm việc người dùng yêu cầu trên một tin đã có: xóa với mọi người tin kho đã gửi (MCP /
 * dashboard ghi yêu cầu) và thả cảm xúc (dashboard / MCP ghi yêu cầu). Khóa tin lấy từ bản gốc trong kho. Trả hàm dừng.
 */
export function startRecallAndReactionLoops(d: {
  conn: WhatsAppConnection;
  db: DatabaseSync;
  log: Logger;
  isReadOnly: () => boolean;
  isListenerConnected: () => boolean;
}): () => void {
  const recaller = new OutboxRecaller({
    db: d.db,
    log: d.log.child({ part: "recall" }),
    isReadOnly: d.isReadOnly,
    recall: async (m) => {
      const key = whatsappKeyOf(d.db, m.msgId) ?? { remoteJid: m.threadId, id: m.msgId, fromMe: true, participant: null };
      await d.conn.deleteForEveryone({ ...key, fromMe: true });
    },
  });
  const reactions = new ReactionSender({
    db: d.db,
    log: d.log.child({ part: "reaction" }),
    isReadOnly: d.isReadOnly,
    isListenerConnected: d.isListenerConnected,
    react: async (r) => {
      const key = whatsappKeyOf(d.db, r.msgId);
      if (!key) throw new Error(outboxT().t("messageGoneFromArchive"));
      await d.conn.react(key, r.icon);
    },
  });
  recaller.start();
  reactions.start();
  return () => {
    recaller.stop();
    reactions.stop();
  };
}
