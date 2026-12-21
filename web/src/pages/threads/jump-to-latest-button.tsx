import { IconChevronsDown } from "../../shared/dashboard-icons";
import { useThreadsT } from "../../i18n/threads.catalog";

/**
 * Nút tròn ở góc dưới vùng tin nhắn, ngay trên ô soạn: hiện khi đã kéo lên đọc tin cũ hoặc đang xem
 * đoạn cũ vừa nhảy tới (`showJumpToLatest`); bấm để về tin mới nhất.
 */
export function JumpToLatestButton({ onClick }: { onClick: () => void }) {
  const { t } = useThreadsT();
  return (
    <button
      type="button"
      onClick={onClick}
      title={t("latestMessage")}
      aria-label={t("latestMessage")}
      className="absolute bottom-4 right-6 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-ink-soft hover:bg-tile hover:text-brand-500"
    >
      <IconChevronsDown size={20} />
    </button>
  );
}
