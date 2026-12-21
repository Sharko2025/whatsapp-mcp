import type { Lang } from "../../../src/shared/i18n/lang";
import type { AttachmentInfo, OutboxStatus } from "../archive-api-types";
import { txFor } from "../i18n/cached-translator";
import { sharedCatalog } from "../i18n/shared.catalog";
import { en } from "../i18n/shared.en";
import type { BadgeTone } from "./ui-bits";

/**
 * Nhãn (Anh / Việt, chữ ở i18n/shared.*.ts) cho các mã trạng thái server trả về. Mã lạ (server thêm trạng thái mới mà
 * web chưa biết) thì hiện nguyên mã thay vì để trống. `lang` bỏ trống = tiếng Việt (chỗ gọi cũ chưa truyền ngôn ngữ).
 */
function lookup(prefix: string, key: string, lang: Lang): string {
  const k = `${prefix}_${key}`;
  return k in en ? txFor(sharedCatalog, lang).raw(k as keyof typeof en) : key;
}

export const mediaStatusLabel = (status: string, lang: Lang = "vi") => lookup("media", status, lang);

/**
 * File chưa xem được, chữ ngắn cho danh sách (kết quả tìm, mục File của hội thoại) để biết trước khi bấm: đã bị xóa
 * khỏi máy chủ thì "Đã hết hạn"; file đã tải thì null.
 */
export function unavailableFileLabel(a: Pick<AttachmentInfo, "status" | "renewState">, lang: Lang = "vi"): string | null {
  if (a.status === "done") return null;
  const { t } = txFor(sharedCatalog, lang);
  if (a.renewState === "deleted") return t("fileExpired");
  if (a.renewState === "waiting") return t("fileRelinking");
  if (a.renewState === "gave_up") return t("fileLinkExpired");
  return mediaStatusLabel(a.status, lang);
}

/** live, history_sync, import, journal_replay */
export const sourceLabel = (source: string, lang: Lang = "vi") => lookup("source", source, lang);

/** draft, approved, sending, sent, failed, cancelled, rejected */
export const outboxStatusLabel = (status: string, lang: Lang = "vi") => lookup("outbox", status, lang);

const OUTBOX_TONE: Record<OutboxStatus, BadgeTone> = {
  draft: "gray",
  approved: "blue",
  sending: "amber",
  sent: "green",
  failed: "red",
  cancelled: "gray",
  rejected: "red",
};
export const outboxStatusTone = (status: OutboxStatus): BadgeTone => OUTBOX_TONE[status] ?? "gray";

/** mcp, cli, dashboard */
export const createdByLabel = (by: string, lang: Lang = "vi") => lookup("createdBy", by, lang);

const EVENT_TONE: Record<string, BadgeTone> = {
  login: "blue",
  connected: "green",
  closed: "amber",
  error: "red",
  gave_up: "red",
  stopped: "gray",
};
export function eventKindInfo(kind: string, lang: Lang = "vi"): { label: string; tone: BadgeTone } {
  return { label: lookup("event", kind, lang), tone: EVENT_TONE[kind] ?? "gray" };
}
