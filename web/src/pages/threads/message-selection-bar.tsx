import { LOCALE } from "../../../../src/shared/i18n/lang";
import { useChatT } from "../../i18n/chat.catalog";
import { useSharedT } from "../../i18n/shared.catalog";
import { IconForward, IconTrash } from "../../shared/message-action-icons";

/**
 * Thanh thay khung soạn khi đang Chọn nhiều tin nhắn: đếm số tin đã chọn, Chuyển tiếp (chỉ tin chữ / link / ảnh; nick Chỉ đọc
 * thì không có), Xóa khỏi kho, Hủy.
 */
export function MessageSelectionBar({
  count,
  forwardableCount,
  onForward,
  onDelete,
  onCancel,
}: {
  count: number;
  forwardableCount: number;
  onForward?: () => void;
  onDelete: () => void;
  onCancel: () => void;
}) {
  const { t, tr, lang } = useChatT();
  const { t: ts } = useSharedT();
  // Số in đậm nên dùng tr() (chèn phần tử React) thay cho tp(): tự chọn dạng số ít / số nhiều
  const plural = new Intl.PluralRules(LOCALE[lang]).select(count) === "one" ? "selectedCount_one" : "selectedCount_other";
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface px-4 py-3">
      <span className="text-[14px] text-ink">
        {tr(plural, { count: <b className="tabular-nums">{count}</b> })}
      </span>
      {onForward && (
        <button
          type="button"
          onClick={onForward}
          disabled={forwardableCount === 0}
          title={count > 0 && forwardableCount === 0 ? t("forwardOnlyHint") : undefined}
          className="ml-auto flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-2 text-[14px] font-bold text-white dark:text-[#2D2926] hover:bg-brand-600 disabled:opacity-40 disabled:hover:bg-brand-500"
        >
          <IconForward size={16} /> {t("forwardButton")}
        </button>
      )}
      <button
        type="button"
        onClick={onDelete}
        disabled={count === 0}
        className={`${onForward ? "" : "ml-auto "}flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-[14px] font-bold text-surface hover:bg-ink/85 disabled:opacity-40 disabled:hover:bg-ink`}
      >
        <IconTrash size={16} /> {t("deleteFromArchive")}
      </button>
      <button type="button" onClick={onCancel} className="rounded-lg border border-line px-3 py-2 text-[14px] text-ink-soft hover:bg-tile">
        {ts("cancel")}
      </button>
    </div>
  );
}
