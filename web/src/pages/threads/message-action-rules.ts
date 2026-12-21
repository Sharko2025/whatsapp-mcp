import type { Lang } from "../../../../src/shared/i18n/lang";
import { txFor } from "../../i18n/cached-translator";
import { chatCatalog } from "../../i18n/chat.catalog";
import type { ArchivedMessage } from "../../archive-api-types";

/** Cỡ menu Thêm (rộng cố định; cao ước lượng để biết có đủ chỗ mở xuống không) */
export const MENU_W = 272;
const MENU_H = 200;
const GAP = 6;
export type MenuPlacement = { left: number; top?: number; bottom?: number };

/**
 * Thao tác trên một tin trong khung chat (thanh nút khi rê chuột + menu Thêm). `reply` / `forward` bỏ trống
 * khi số Chỉ đọc (không gửi gì). `ids` của Chọn nhiều / Xóa: cả album khi tin là khung album.
 */
export type MessageActions = {
  reply?: (msg: ArchivedMessage) => void;
  /** Một tin, hoặc mọi tin của album */
  forward?: (messages: ArchivedMessage[]) => void;
  /** Thả cảm xúc (emoji của 6 cảm xúc nhanh; chuỗi rỗng = gỡ) */
  react?: (msg: ArchivedMessage, code: string) => void;
  copy: (text: string) => void;
  startSelect: (ids: number[]) => void;
  remove: (ids: number[]) => void;
};

/** Không phải lời của ai: thông báo nhóm, tin hệ thống, tin xem một lần, cuộc gọi */
const NOT_A_MESSAGE = new Set(["group_event", "system", "view_once", "call"]);

/** Không trả lời được tin đã xóa với mọi người hay thông báo */
export const canReply = (m: ArchivedMessage) => m.recalledAt === null && !NOT_A_MESSAGE.has(m.msgType);

/** Thả cảm xúc cần khóa WhatsApp của tin (tin nhập từ máy thì không); không vào tin đã xóa */
export const canReact = (m: ArchivedMessage) => m.recalledAt === null && m.source !== "import" && !NOT_A_MESSAGE.has(m.msgType);

/** Ảnh đã tải về kho của một tin - chỉ để hiện ảnh nhỏ khi xem lại tin sẽ chuyển tiếp (WhatsApp chuyển nguyên tin) */
export const forwardablePhoto = (m: ArchivedMessage) => m.attachments.find((a) => a.kind === "photo" && a.status === "done") || null;

/** WhatsApp chuyển tiếp NGUYÊN tin (chữ, ảnh, video, file...) - trừ thông báo, tin xem một lần, tin nhập từ máy */
export const canForward = (m: ArchivedMessage) => m.recalledAt === null && m.source !== "import" && !NOT_A_MESSAGE.has(m.msgType);

/** Chú thích của nút Chuyển tiếp khi không tin nào chuyển được */
export const notForwardableHint = (_messages: ArchivedMessage[], lang: Lang) => txFor(chatCatalog, lang).t("notForwardable");

/** Khớp MAX_FORWARD_TARGETS / MAX_FORWARD_ITEMS phía server (src/outbox/enqueue-forward-request.ts) */
export const MAX_FORWARD_TARGETS = 20;
export const MAX_FORWARD_ITEMS = 50;

/**
 * Chuyển tiếp nhiều tin (Chọn nhiều tin nhắn): tin nào đi được (chữ, link, ảnh; theo thứ tự thời gian như máy chủ xếp), bao
 * nhiêu tin bị bỏ qua, tổng số tin sẽ gửi (số tin x số nơi, chưa kể lời nhắn) và có quá mức một lần không.
 */
export function forwardPlan(messages: ArchivedMessage[], targetCount: number) {
  const forwardable = messages
    .filter(canForward)
    .sort((a, b) => (a.sentAt < b.sentAt ? -1 : a.sentAt > b.sentAt ? 1 : a.id - b.id));
  const total = forwardable.length * targetCount;
  return { forwardable, skipped: messages.length - forwardable.length, total, tooMany: total > MAX_FORWARD_ITEMS };
}

/** Chữ để Copy: chữ của tin (tin link là chữ người gửi gõ, có link); album thì chú thích; không có chữ thì null */
export function copyTextOf(m: ArchivedMessage, album: ArchivedMessage[] | null): string | null {
  const text = album ? album.map((p) => p.text.trim()).filter(Boolean).join("\n") : (m.link?.text ?? m.text);
  return text.trim() ? text : null;
}

/**
 * Chỗ đặt menu: mép menu thẳng mép nút Thêm (tin người khác: mép trái, menu trải sang phải; tin mình: mép
 * phải, trải sang trái), nằm ngay trên nút khi phía dưới không đủ chỗ, không thì ngay dưới. Dùng vị trí cố định trên
 * màn hình để menu không bị khung chat cắt mất, và luôn nằm trong cửa sổ.
 */
export function menuPosition(
  button: { left: number; right: number; top: number; bottom: number },
  self: boolean,
  viewport: { width: number; height: number },
): MenuPlacement {
  const left = Math.min(Math.max(8, self ? button.right - MENU_W : button.left), viewport.width - MENU_W - 8);
  const up = viewport.height - button.bottom < MENU_H + GAP + 8;
  return up ? { left, bottom: viewport.height - button.top + GAP } : { left, top: button.bottom + GAP };
}
