import { useState } from "react";
import type { AttachmentInfo } from "../../archive-api-types";
import { api, errorText } from "../../dashboard-api-client";
import { IconFileText, IconImage, IconRefresh } from "../../shared/action-and-media-icons";
import type { Lang } from "../../../../src/shared/i18n/lang";
import { txFor } from "../../i18n/cached-translator";
import { chatCatalog, useChatT } from "../../i18n/chat.catalog";
import { useSharedT } from "../../i18n/shared.catalog";
import { mediaStatusLabel } from "../../shared/archive-status-labels";

const isImageKind = (kind: AttachmentInfo["kind"]) => kind === "photo" || kind === "gif" || kind === "sticker";

/** Chữ cho file đã bị xóa khỏi máy chủ */
const EXPIRED_LABEL: Record<AttachmentInfo["kind"], "expiredPhoto" | "expiredVideo" | "expiredVoice" | "expiredFile"> = {
  photo: "expiredPhoto",
  gif: "expiredPhoto",
  sticker: "expiredPhoto",
  video: "expiredVideo",
  voice: "expiredVoice",
  file: "expiredFile",
};

/** Nhãn trạng thái của file chưa xem được; link hết hạn có nhãn riêng */
function statusLabel(att: AttachmentInfo, retried: boolean, lang: Lang): string {
  const { t } = txFor(chatCatalog, lang);
  if (retried || att.renewState === "waiting") return t("relinking");
  if (att.renewState === "gave_up") return t("expiredOnServer");
  return mediaStatusLabel(att.status, lang);
}

/** Nút Thử lại: nhờ daemon tải lại (hết hạn thì xin điện thoại gửi lại); nhớ đúng bản `att` lúc bấm để hiện "Đang xin lại link" */
function useRetry(att: AttachmentInfo, onRetried?: () => void) {
  const [retriedAtt, setRetriedAtt] = useState<AttachmentInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const retried = retriedAtt === att;
  async function retry() {
    setBusy(true);
    setError(null);
    try {
      await api.attachmentRetry(att.id);
      setRetriedAtt(att);
      onRetried?.();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  // File đã bị xóa khỏi máy chủ (`renewState` "deleted") thì xin lại cũng vô ích: không có nút
  const canRetry = att.status === "failed" && att.renewState !== "deleted" && !retried;
  return { retried, busy, error, canRetry, retry };
}

/**
 * File chưa xem được trong khung chat: tên + trạng thái, tải hỏng thì có nút Thử lại. File đã bị xóa
 * khỏi máy chủ hiện chữ "Ảnh đã hết hạn", "File đã hết hạn"..., không có nút.
 * `compact` = ô vuông nhỏ trong album ảnh: biểu tượng + chữ ngắn ở giữa.
 */
export function UnavailableAttachment({
  att,
  name,
  onRetried,
  compact = false,
}: {
  att: AttachmentInfo;
  name: string;
  onRetried?: () => void;
  compact?: boolean;
}) {
  const r = useRetry(att, onRetried);
  const { t, lang } = useChatT();
  const { t: ts } = useSharedT();
  const deleted = att.renewState === "deleted";
  const hint = deleted ? t("expiredHint") : att.status === "removed" ? t("removedHint") : undefined;
  const Icon = isImageKind(att.kind) ? IconImage : IconFileText;
  const retryButton = r.canRetry && (
    <button
      type="button"
      disabled={r.busy}
      onClick={r.retry}
      title={t("retryTitle")}
      className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-bold text-brand-500 hover:bg-[#2D2926]/5 disabled:opacity-50 dark:hover:bg-white/10"
    >
      <IconRefresh size={13} /> {r.busy ? t("retrySending") : ts("retry")}
    </button>
  );

  if (compact) {
    return (
      <div className="flex flex-col items-center gap-1 text-center text-[11.5px] leading-tight text-chat-time" title={hint}>
        <Icon size={18} />
        <span>{deleted ? t("expired") : statusLabel(att, r.retried, lang)}</span>
        {retryButton}
      </div>
    );
  }

  // Ảnh / video đã bị xóa: chỉ một câu; file thì giữ tên file để biết là file nào
  const label = deleted ? (att.kind === "file" ? t("nameExpired", { name }) : t(EXPIRED_LABEL[att.kind])) : null;
  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-[#2D2926]/15 bg-bubble px-3 py-2 text-[13px] text-chat-time dark:border-white/15"
      title={hint}
    >
      <Icon size={16} />
      {label ? (
        <span className="min-w-0 truncate">{label}</span>
      ) : (
        <>
          <span className="min-w-0 truncate">{name}</span>
          <span className="shrink-0 text-[12px]">· {statusLabel(att, r.retried, lang)}</span>
        </>
      )}
      {retryButton}
      {r.error && <span className="w-full text-[12px] text-ink">✕ {r.error}</span>}
    </div>
  );
}
