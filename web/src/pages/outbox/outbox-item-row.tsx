import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { OutboxItem } from "../../archive-api-types";
import { IconClock, IconFileText, IconImage, IconPlay } from "../../shared/action-and-media-icons";
import { createdByLabel } from "../../shared/archive-status-labels";
import { IconChat, IconCheck, IconClose, IconWarning } from "../../shared/dashboard-icons";
import { formatClock, formatDateTime } from "../../shared/format-archive-time";
import { formatFileSize } from "../../shared/format-file-size";
import { IconPencil, IconUndo } from "../../shared/message-action-icons";
import { ThreadAvatar } from "../../shared/thread-avatar";
import { threadDisplayName } from "../../shared/thread-kind-badge";
import { btnClass } from "../../shared/ui-bits";
import { useOutboxT } from "../../i18n/outbox.catalog";
import { attention, canSendNow, modeKey, statusLine, type StatusIcon, type StatusTone } from "./outbox-list-display";
import { OutboxMessageBubble } from "./outbox-message-bubble";

const TONE_TEXT: Record<StatusTone, string> = {
  // Bảng màu Pebsteel không có vàng/xanh lá/đỏ: trạng thái phân biệt bằng icon đi kèm (STATUS_ICON) + chữ
  amber: "text-ink",
  blue: "text-brand-600",
  green: "text-ink",
  red: "font-bold text-ink",
  gray: "text-ink-soft",
};
const STATUS_ICON: Record<StatusIcon, ReactNode> = {
  draft: <IconPencil size={14} />,
  clock: <IconClock size={14} />,
  check: <IconCheck size={14} />,
  error: <IconWarning size={14} />,
  recall: <IconUndo size={14} />,
  cancel: <IconClose size={14} />,
};
const ROW_BG = { warning: "bg-brand-50", danger: "bg-brand-100" };
const CHIP = "shrink-0 rounded-full bg-tile px-2 py-px text-[11.5px] text-ink-soft";
const QUIET_BTN = "inline-flex items-center gap-1 rounded px-1 text-[12.5px] text-ink-soft hover:text-ink disabled:opacity-50";

/**
 * Một tin trong Hàng đợi, gọn như một dòng danh sách hội thoại: avatar, tên hội thoại + loại tin, trạng thái kèm giờ ở góc phải,
 * nội dung như bong bóng tin mình gửi, file đính kèm, một dòng phụ (ai tạo, lô, ghi chú) và nút theo trạng thái (tin lẻ đang
 * hẹn giờ có Hủy + Gửi ngay).
 */
export function OutboxItemRow(props: {
  item: OutboxItem;
  timeZone: string;
  now: Date;
  busy: boolean;
  onApprove: () => void;
  onCancel: () => void;
  onRecall: () => void;
  /** Tin lẻ đang hẹn giờ: gửi luôn bây giờ */
  onSendNow: () => void;
}) {
  const { item, timeZone: tz, busy } = props;
  const { t, lang } = useOutboxT();
  const status = statusLine(item, tz, lang, props.now);
  const mode = modeKey(item);
  const flag = attention(item);
  const threadPath = `/threads/${encodeURIComponent(item.threadId)}`;
  const recalling = !!item.recallRequestedAt && !item.recalledAt && !item.recallError;
  const canRecall = item.status === "sent" && !item.recalledAt && !recalling;
  const canCancel = item.status === "draft" || item.status === "approved";
  // Giờ tạo chỉ đáng ghi khi góc phải đang ghi giờ khác (gửi lúc / chưa gửi)
  const meta = [
    createdByLabel(item.createdBy, lang),
    item.status === "draft" || item.status === "approved" ? t("createdAt", { time: formatClock(item.createdAt, tz) }) : null,
    // Nháp có hẹn giờ: góc phải chỉ ghi "Nháp chờ duyệt", giờ hẹn nằm ở đây (tin đã duyệt thì góc phải ghi "Gửi lúc ...")
    item.status === "draft" && item.notBefore ? t("sendsFrom", { time: formatDateTime(item.notBefore, tz) }) : null,
    item.batchId ? t(item.mode === "batch" ? "batchId" : "shareId", { id: item.batchId.slice(0, 8) }) : null,
  ].filter(Boolean);
  const avatar = {
    threadId: item.threadId,
    threadType: item.threadType,
    name: item.threadName,
    avatarUrl: item.threadAvatarUrl,
    memberAvatars: item.memberAvatars,
    memberCount: item.memberCount,
  };

  return (
    <li className={`flex gap-3 border-t border-line px-4 py-3 ${flag ? ROW_BG[flag] : ""}`}>
      <Link to={threadPath} className="shrink-0" title={t("openThread")} aria-label={t("openThreadNamed", { name: threadDisplayName(item.threadName, lang) })}>
        <ThreadAvatar t={avatar} />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Link to={threadPath} className="min-w-0 truncate text-[14.5px] font-bold text-ink hover:text-brand-600" title={t("openThread")}>
            {threadDisplayName(item.threadName, lang)}
          </Link>
          {item.threadType === "group" && <span className={CHIP}>{t("group")}</span>}
          {mode !== "modeSingle" && <span className={CHIP}>{t(mode)}</span>}
          <span className={`ml-auto inline-flex shrink-0 items-center gap-1 text-[12.5px] font-bold ${TONE_TEXT[status.tone]}`}>
            {STATUS_ICON[status.icon]}
            {status.text}
          </span>
        </div>

        {item.text && <OutboxMessageBubble text={item.text} />}
        {item.files.length > 0 && (
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {item.files.map((f, i) => (
              <li key={i} className="inline-flex max-w-full items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5 text-[12px] text-ink">
                {f.kind === "image" ? <IconImage size={13} /> : f.kind === "video" ? <IconPlay size={13} /> : <IconFileText size={13} />}
                <span className="truncate">{f.name}</span>
                <span className="shrink-0 text-ink-soft">{formatFileSize(f.size, lang)}</span>
              </li>
            ))}
          </ul>
        )}
        {item.error && <p className="mt-1.5 text-[12.5px] text-ink [overflow-wrap:anywhere]">{t("notSent", { error: item.error })}</p>}
        {item.recallError && !item.recalledAt && (
          <p className="mt-1.5 text-[12.5px] text-ink [overflow-wrap:anywhere]">{t("notRecalled", { error: item.recallError })}</p>
        )}
        {item.note && <p className="mt-1 text-[12.5px] text-ink-soft [overflow-wrap:anywhere]">{t("note", { note: item.note })}</p>}

        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="min-w-0 truncate text-[12px] text-ink-soft">{meta.join(" · ")}</span>
          <span className="ml-auto flex items-center gap-2">
            {canRecall && (
              <button type="button" className={QUIET_BTN} disabled={busy} onClick={props.onRecall}>
                <IconUndo size={14} /> {t("recall")}
              </button>
            )}
            {item.status === "sent" && (
              <Link to={threadPath} className={QUIET_BTN}>
                <IconChat size={14} /> {t("openThread")}
              </Link>
            )}
            {canCancel && (
              <button type="button" className={btnClass("secondary", "sm")} disabled={busy} onClick={props.onCancel}>
                {t("cancel")}
              </button>
            )}
            {item.status === "draft" && (
              <button type="button" className={btnClass("primary", "sm")} disabled={busy} onClick={props.onApprove}>
                {t("approve")}
              </button>
            )}
            {canSendNow(item, props.now) && (
              <button type="button" className={btnClass("primary", "sm")} disabled={busy} onClick={props.onSendNow}>
                {t("sendNow")}
              </button>
            )}
          </span>
        </div>
      </div>
    </li>
  );
}
