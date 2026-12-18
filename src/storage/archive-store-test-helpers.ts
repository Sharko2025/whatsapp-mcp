import type { NormalizedMessage } from "../archive/archived-message-types.js";

/** Tin mẫu cho test; ghi đè trường cần thiết qua `overrides` */
export function sampleMessage(overrides: Partial<NormalizedMessage> = {}): NormalizedMessage {
  const base: NormalizedMessage = {
    msgId: "1000",
    cliMsgId: null,
    threadId: "u-lan",
    threadType: "user",
    senderId: "u-lan",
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
