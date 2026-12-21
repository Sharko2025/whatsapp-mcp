import { IconSend } from "../../shared/action-and-media-icons";
import { useComposerT } from "../../i18n/composer.catalog";

/** Nút gửi 30x30 bo 3px: cạnh dòng chữ, hay cuối thanh định dạng khi bật định dạng */
export function ComposerSendButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  const { t } = useComposerT();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={t("sendNowTitle")}
      aria-label={t("sendNow")}
      className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[3px] text-brand-500 hover:bg-tile disabled:text-ink-soft/50 disabled:hover:bg-transparent"
    >
      <IconSend size={20} />
    </button>
  );
}
