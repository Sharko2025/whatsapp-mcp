import type { OverviewResponse } from "../../archive-api-types";
import { useDashboardShell } from "../../layout/dashboard-shell-context";
import { IconImage } from "../../shared/action-and-media-icons";
import { formatFileSize } from "../../shared/format-file-size";
import { StatCard } from "../../shared/ui-bits";
import { useOverviewT } from "../../i18n/overview.catalog";
import { archiveTotalBytes } from "../settings/storage/storage-display-rules";

/**
 * Thẻ "File đính kèm" của Tổng quan: cùng số với Cài đặt > Quản lý dữ liệu (số file đã tải, dung lượng kho đo trên ổ), kèm số
 * file chưa tải được (link hết hạn, đã bị xóa khỏi máy chủ WhatsApp). Bấm để mở Quản lý dữ liệu. Trước đây đếm cả file chưa tải và cộng dung lượng
 * từng tin (file dùng chung bị cộng lặp) nên lệch hẳn so với Quản lý dữ liệu.
 */
export function OverviewMediaStatCard({ storage }: { storage: OverviewResponse["storage"] }) {
  const { openSettings } = useDashboardShell();
  const { t, fmt, lang } = useOverviewT();
  const disk = storage.disk;
  return (
    <button
      type="button"
      onClick={() => openSettings("data")}
      title={t("openDataManagement")}
      className="rounded-2xl text-left transition-colors focus-visible:outline-2 focus-visible:outline-brand-500"
    >
      <StatCard
        icon={IconImage}
        label={t("downloadedFiles")}
        value={fmt.number(storage.downloadedFiles)}
        sub={
          <>
            <span className="block">{disk ? t("archiveOnDisk", { size: formatFileSize(archiveTotalBytes(disk), lang) }) : t("measuringArchive")}</span>
            {storage.failedFiles > 0 && (
              <span className="block text-ink">{t("failedFiles", { count: fmt.number(storage.failedFiles) })}</span>
            )}
          </>
        }
      />
    </button>
  );
}
