import { useState } from "react";
import type { AttachmentInfo } from "../../archive-api-types";
import { IconDownload, IconFileText } from "../../shared/action-and-media-icons";
import { isDocxFile } from "../../shared/docx-file-rules";
import { DocxViewerDialog } from "../../shared/docx-viewer-dialog";
import { useChatT } from "../../i18n/chat.catalog";
import { formatFileSize } from "../../shared/format-file-size";
import { downloadUrlOf, opensInBrowser } from "../../shared/same-origin-media-url";

const CARD = "flex items-center gap-2.5 rounded-md border border-[#2D2926]/10 bg-surface/80 text-chat-ink hover:bg-surface dark:border-white/10";
const OPEN = "flex min-w-0 flex-1 items-center gap-2.5 py-2 pl-3 text-left";

/**
 * Thẻ file đã tải trong khung chat. File trình duyệt xem được (PDF, ảnh, văn bản; nhạc / video khi không có trình phát
 * phía trên): bấm thẻ là mở tab mới bằng trình xem của trình duyệt. File Word (.docx): bấm là mở cửa sổ đọc ngay trong kho.
 * Hai loại này có nút tải nhỏ bên phải để lưu về máy. Loại còn lại (Excel, nén, .doc cũ...): bấm là tải về như trước.
 */
export function MessageFileCard({ att, url, name, hasPlayer }: { att: AttachmentInfo; url: string; name: string; hasPlayer: boolean }) {
  const [docxOpen, setDocxOpen] = useState(false);
  const { t, lang } = useChatT();
  const label = (
    <>
      <IconFileText size={20} className="shrink-0 text-brand-500" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-bold">{name}</span>
        <span className="block text-[11px] text-ink-soft">{formatFileSize(att.sizeBytes, lang)}</span>
      </span>
    </>
  );
  const docx = isDocxFile(att.fileName, att.mime);

  if (docx || (!hasPlayer && opensInBrowser(att.mime))) {
    return (
      <div className={`${CARD} pr-1.5`}>
        {docx ? (
          <button type="button" onClick={() => setDocxOpen(true)} title={t("viewInArchive")} className={OPEN}>
            {label}
          </button>
        ) : (
          <a href={url} target="_blank" rel="noopener noreferrer" title={t("openInNewTab")} className={OPEN}>
            {label}
          </a>
        )}
        <a
          href={downloadUrlOf(url)}
          download={att.fileName ?? true}
          title={t("downloadFile")}
          aria-label={t("downloadFile")}
          className="shrink-0 rounded p-1.5 text-ink-soft hover:bg-tile hover:text-brand-500"
        >
          <IconDownload size={16} />
        </a>
        {docxOpen && <DocxViewerDialog url={url} fileName={att.fileName} sizeBytes={att.sizeBytes} onClose={() => setDocxOpen(false)} />}
      </div>
    );
  }
  return (
    <a href={downloadUrlOf(url)} download={att.fileName ?? true} className={`${CARD} px-3 py-2`} title={t("downloadFile")}>
      {label}
      <IconDownload size={16} className="shrink-0 text-ink-soft" />
    </a>
  );
}
