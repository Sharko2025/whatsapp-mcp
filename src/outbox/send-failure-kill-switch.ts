import type { DatabaseSync } from "node:sqlite";
import { markSendFailed, type OutboxItem } from "../storage/outbox-store.js";
import { setKillSwitch } from "../storage/send-control-store.js";
import { outboxT } from "../i18n/server-text.js";

/**
 * Ghi một lần gửi hỏng và bật khóa khẩn cấp (CLAUDE.md: lỗi gửi đầu tiên bật kill switch). WhatsApp khóa số rất nặng tay
 * (luật chặt hơn zalo-mcp, CLAUDE.md), và người nhận đã bị cổng gửi giới hạn về hội thoại đã có / người trong danh bạ - nên KHÔNG có ngoại lệ
 * "người chưa kết bạn" như zalo-mcp: mọi lỗi gửi đều dừng hàng đợi để người dùng xem rồi tự mở lại.
 */
export function recordSendFailure(db: DatabaseSync, item: OutboxItem, message: string): { killed: boolean } {
  markSendFailed(db, item.id, message);
  setKillSwitch(db, true, outboxT().t("killSendFailed", { id: item.id, detail: message }));
  return { killed: true };
}
