import type { ArchivedMessage } from "../../archive-api-types";
import type { Lang } from "../../../../src/shared/i18n/lang";
import { txFor } from "../../i18n/cached-translator";
import { sharedCatalog } from "../../i18n/shared.catalog";
import { dayKey, formatClock, formatDayHeading } from "../../shared/format-archive-time";

/**
 * Bố cục khung chat: tin liên tiếp của CÙNG một người, cách nhau không quá
 * vài phút, gộp thành một cụm - avatar (và tên trong nhóm) chỉ ở tin đầu cụm, giờ chỉ
 * ở tin cuối cụm. Vạch giờ "21:03 Hôm nay" / "09:15 Thứ Năm, 12/03/2026" đặt ở tin đầu,
 * khi sang ngày mới, và sau mỗi lần ngắt quãng lâu.
 */
export const GROUP_GAP_MS = 5 * 60_000;
/** Hai tin cách nhau từ chừng này trở lên thì chèn vạch giờ mới (ngưỡng tự chọn) */
export const SEPARATOR_GAP_MS = 60 * 60_000;

/** Tin hệ thống ("X đã thêm Y vào nhóm", "Mã bảo mật đã thay đổi"): hiện giữa khung, không thuộc cụm nào */
export const isSystemMessage = (m: Pick<ArchivedMessage, "msgType">) => m.msgType === "group_event" || m.msgType === "system";

export type MessageLayout = {
  /** Vạch giờ đặt TRƯỚC tin này ("21:03 Hôm nay"); null nếu cùng ngày và gần tin trước */
  separatorLabel: string | null;
  firstInGroup: boolean;
  lastInGroup: boolean;
};

const senderKey = (m: ArchivedMessage) => `${m.isSelf ? "me" : "them"}:${m.senderId}`;

/** Hai tin liền nhau (a trước b) cùng một cụm: cùng người, cùng ngày, cách nhau không quá GROUP_GAP_MS */
export function sameGroup(a: ArchivedMessage | undefined, b: ArchivedMessage | undefined, tz: string): boolean {
  if (!a || !b || isSystemMessage(a) || isSystemMessage(b)) return false;
  if (senderKey(a) !== senderKey(b) || dayKey(a.sentAt, tz) !== dayKey(b.sentAt, tz)) return false;
  return Math.abs(Date.parse(b.sentAt) - Date.parse(a.sentAt)) <= GROUP_GAP_MS;
}

/**
 * "Hôm nay", "Hôm qua", hoặc "Thứ Năm, 12/03/2026" theo giờ của kho; tiếng Anh "Today", "Yesterday", "Thursday, 12/03/2026".
 * `lang` bỏ trống = tiếng Việt (chỗ gọi cũ chưa truyền ngôn ngữ).
 */
export function chatDayLabel(iso: string, tz: string, now: Date = new Date(), lang: Lang = "vi"): string {
  const key = dayKey(iso, tz);
  const { t } = txFor(sharedCatalog, lang);
  if (key === dayKey(now.toISOString(), tz)) return t("today");
  if (key === dayKey(new Date(now.getTime() - 86_400_000).toISOString(), tz)) return t("yesterday");
  return formatDayHeading(iso, tz, lang);
}

export function layoutMessages(messages: ArchivedMessage[], tz: string, lang: Lang, now: Date = new Date()): MessageLayout[] {
  return layoutSpans(
    messages.map((m) => ({ head: m, tail: m })),
    tz,
    lang,
    now,
  );
}

/**
 * Như `layoutMessages` cho các mục gộp nhiều tin (cụm sticker): khoảng cách với mục TRƯỚC tính từ tin đầu (`head`), với mục
 * SAU tính từ tin cuối (`tail`) - cụm 9 sticker kéo dài vài phút thì tin kế tiếp vẫn cùng cụm, không mọc avatar / vạch giờ sai.
 */
export function layoutSpans(spans: Array<{ head: ArchivedMessage; tail: ArchivedMessage }>, tz: string, lang: Lang, now: Date = new Date()): MessageLayout[] {
  return spans.map(({ head, tail }, i) => {
    const prev = spans[i - 1]?.tail;
    const next = spans[i + 1]?.head;
    const separator =
      !prev ||
      dayKey(prev.sentAt, tz) !== dayKey(head.sentAt, tz) ||
      Date.parse(head.sentAt) - Date.parse(prev.sentAt) >= SEPARATOR_GAP_MS;
    return {
      separatorLabel: separator
        ? txFor(sharedCatalog, lang).t("daySeparator", { time: formatClock(head.sentAt, tz), day: chatDayLabel(head.sentAt, tz, now, lang) })
        : null,
      firstInGroup: !sameGroup(prev, head, tz),
      lastInGroup: !sameGroup(tail, next, tz),
    };
  });
}
