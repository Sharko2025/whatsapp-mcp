import type { NormalizedMessage } from "../archive/archived-message-types.js";

/** Tin mẫu cho test; ghi đè trường cần thiết qua `overrides` */
export function sampleMessage(overrides: Partial<NormalizedMessage> = {}): NormalizedMessage {
  const base: NormalizedMessage = {
    msgId: "3EB0A0000000000000001000",
    cliMsgId: null,
    threadId: "84901110001@s.whatsapp.net",
    threadType: "user",
    senderId: "84901110001@s.whatsapp.net",
    senderName: "Lan",
    isSelf: false,
    msgType: "text",
    text: "Chào anh",
    quoteMsgId: null,
    sentAt: "2026-10-28T03:00:00.000Z",
    attachments: [],
    extrasJson: null,
    rawJson: "{}",
  };
  return { ...base, ...overrides, extrasJson: overrides.extrasJson ?? base.extrasJson };
}
