import { useChatT } from "../../i18n/chat.catalog";
import { IconEye, IconEyeOff } from "../../shared/dashboard-icons";

/** Tin đã thu hồi: chữ xám thay cho nội dung, nút con mắt để xem lại nội dung kho đã lưu */
export function RecalledNote({ onReveal }: { onReveal: () => void }) {
  const { t } = useChatT();
  return (
    <div className="flex items-center gap-2 text-[14.5px] text-chat-time">
      <span>{t("recalledNote")}</span>
      <button
        type="button"
        onClick={onReveal}
        title={t("recalledReveal")}
        aria-label={t("recalledRevealLabel")}
        className="rounded-full p-1 text-chat-time hover:bg-[#2D2926]/[0.06] hover:text-chat-ink dark:hover:bg-white/10"
      >
        <IconEye size={16} />
      </button>
    </div>
  );
}

/** Đang xem nội dung tin đã thu hồi: nhãn đỏ + nút ẩn lại */
export function RecalledShownLabel({ title, onHide }: { title: string; onHide: () => void }) {
  const { t } = useChatT();
  return (
    <span className="inline-flex items-center gap-1 font-bold text-ink" title={title}>
      {t("recalledShown")}
      <button type="button" onClick={onHide} title={t("recalledHide")} aria-label={t("recalledHideLabel")} className="rounded-full p-0.5 hover:bg-[#2D2926]/[0.06] dark:hover:bg-white/10">
        <IconEyeOff size={14} />
      </button>
    </span>
  );
}
