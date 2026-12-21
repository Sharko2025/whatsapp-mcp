import { Link } from "react-router-dom";
import type { OutboxItem } from "../../archive-api-types";
import { formatDateTime } from "../../shared/format-archive-time";
import { useComposerT } from "../../i18n/composer.catalog";

/** Dòng kết quả dưới ô soạn tin: đang gửi / đã gửi / lỗi / đã lưu nháp / đã hẹn giờ */
export function OutboxSendStatusLine({
  item,
  timedOut,
  timeZone,
  onDismiss,
}: {
  item: OutboxItem;
  timedOut: boolean;
  timeZone: string;
  onDismiss: () => void;
}) {
  const { t } = useComposerT();
  let tone = "text-ink-soft";
  let text: string;
  switch (item.status) {
    case "draft":
      text = t("statusDraft", { id: item.id });
      break;
    case "approved":
      if (item.notBefore && new Date(item.notBefore).getTime() > Date.now() + 60_000) {
        text = t("statusScheduled", { time: formatDateTime(item.notBefore, timeZone) });
      } else {
        text = timedOut ? t("statusWaitingLong") : t("statusWaiting");
      }
      break;
    case "sending":
      text = timedOut ? t("statusSendingLong") : t("statusSending");
      tone = "text-ink";
      break;
    case "sent":
      text = t("statusSent", { time: formatDateTime(item.finishedAt, timeZone) });
      tone = "text-ink";
      break;
    case "failed":
    case "rejected":
      text = t(item.status === "failed" ? "statusFailed" : "statusRejected", { error: item.error ?? t("statusNoReason") });
      tone = "text-ink";
      break;
    case "cancelled":
      text = t("statusCancelled");
      break;
    default:
      text = item.status;
  }

  return (
    <div className="flex items-start justify-between gap-3 text-[12px]">
      <p className={`min-w-0 break-words ${tone}`}>
        {text}{" "}
        {(item.status === "draft" || timedOut || item.status === "approved") && (
          <Link to="/outbox" className="font-bold text-brand-600 underline-offset-2 hover:underline">
            {t("openOutbox")}
          </Link>
        )}
      </p>
      <button type="button" onClick={onDismiss} className="shrink-0 text-ink-soft hover:text-ink">
        {t("hide")}
      </button>
    </div>
  );
}
