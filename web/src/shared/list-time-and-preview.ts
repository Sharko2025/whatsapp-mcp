import type { Lang } from "../../../src/shared/i18n/lang";
import type { LastMessagePreview, ThreadKind } from "../archive-api-types";
import { txFor } from "../i18n/cached-translator";
import { sharedCatalog } from "../i18n/shared.catalog";

/**
 * Thời gian ở danh sách hội thoại: "Vài giây", "20 phút", "3 giờ",
 * "7 ngày", rồi ngày "21/10" (khác năm thì "21/10/25"). Tiếng Anh: "Just now", "20m", "3h", "7d". Module thuần.
 */
export function listTime(iso: string | null | undefined, timeZone: string, lang: Lang, now: Date = new Date()): string {
  if (!iso) return "";
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return "";
  const diff = Math.max(0, now.getTime() - t.getTime());
  const minutes = Math.floor(diff / 60_000);
  const tx = txFor(sharedCatalog, lang);
  if (minutes < 1) return tx.t("listJustNow");
  if (minutes < 60) return tx.t("listMinutes", { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return tx.t("listHours", { n: hours });
  const days = Math.floor(hours / 24);
  if (days <= 7) return tx.t("listDays", { n: days });
  const day = (d: Date) => {
    let parts: Intl.DateTimeFormatPart[];
    try {
      parts = new Intl.DateTimeFormat("en-GB", { timeZone, day: "2-digit", month: "2-digit", year: "2-digit" }).formatToParts(d);
    } catch {
      parts = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "2-digit" }).formatToParts(d);
    }
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    return { dm: `${get("day")}/${get("month")}`, yy: get("year") };
  };
  const a = day(t);
  return a.yy === day(now).yy ? a.dm : `${a.dm}/${a.yy}`;
}

export type PreviewIcon = "file" | "image" | "video" | "sticker" | "voice";
export type PreviewParts = { prefix: string; icon: PreviewIcon | null; text: string };

/** Biểu tượng + chữ ("🖼 Hình ảnh", "▶ Video", "☺ Sticker"), không ngoặc vuông */
const KIND_PREVIEW: Record<string, { icon: PreviewIcon | null; text: "previewPhoto" | "previewVideo" | "previewGif" | "previewSticker" | "previewVoice" }> = {
  photo: { icon: "image", text: "previewPhoto" },
  video: { icon: "video", text: "previewVideo" },
  gif: { icon: "image", text: "previewGif" },
  sticker: { icon: "sticker", text: "previewSticker" },
  voice: { icon: "voice", text: "previewVoice" },
};

/**
 * Dòng xem trước tin cuối: "Bạn: " cho tin mình gửi, "Tên đầy đủ: " (tên gợi nhớ nếu có)
 * cho tin người khác trong nhóm; file hiện tên file (kèm biểu tượng ghim), ảnh / video hiện biểu tượng
 * + chữ, sticker / tin thoại cũng biểu tượng + chữ.
 */
export function previewParts(last: LastMessagePreview | null, threadType: ThreadKind, lang: Lang): PreviewParts {
  if (!last) return { prefix: "", icon: null, text: "" };
  // Tin hệ thống ("X đã thêm Y vào nhóm") đã là câu đầy đủ: không thêm "Bạn: " / tên người gửi
  if (last.msgType === "group_event") return { prefix: "", icon: null, text: last.text.trim() };
  const { t } = txFor(sharedCatalog, lang);
  const sender = last.senderName?.trim() ?? "";
  const prefix = last.isSelf ? t("previewYou") : threadType === "group" && sender ? `${sender}: ` : "";
  if (last.recalled) return { prefix, icon: null, text: t("previewRecalled") };
  if (last.attachmentKind === "file") return { prefix, icon: "file", text: last.attachmentName ?? t("previewFile") };
  const firstLine = last.text.split("\n").find((l) => l.trim())?.trim() ?? "";
  const kind = last.attachmentKind ? KIND_PREVIEW[last.attachmentKind] : undefined;
  if (kind) {
    // Ảnh có chú thích thì hiện chú thích
    return { prefix, icon: kind.icon, text: firstLine && firstLine !== "[sticker]" ? firstLine : t(kind.text) };
  }
  return { prefix, icon: null, text: firstLine || `[${last.msgType}]` };
}
