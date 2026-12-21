import { IconClock, IconFileText } from "../../shared/action-and-media-icons";
import { IconPhoto, IconTextFormat } from "../../shared/composer-icons";
import { ComposerAttachMenu } from "./composer-attach-menu";
import { ComposerToolButton } from "./composer-tool-button";
import { useComposerT } from "../../i18n/composer.catalog";

/**
 * Hàng công cụ phía trên ô soạn, thứ tự: Gửi hình ảnh, Đính kèm File, Định dạng tin nhắn; rồi Hẹn giờ, Lưu nháp của
 * kho. Số đo: nút 32x32 cách nhau 12px, icon 24px, lề trái 8px, lề trên / dưới 4px.
 */
export function ComposerTopToolbar(p: {
  busy: boolean;
  draftBusy: boolean;
  canSubmit: boolean;
  formatOn: boolean;
  scheduleOpen: boolean;
  length: number;
  maxLength: number;
  onPhoto: () => void;
  onPickFiles: () => void;
  onPickFolder: () => void;
  onToggleFormat: () => void;
  onSchedule: () => void;
  onDraft: () => void;
}) {
  const { t } = useComposerT();
  return (
    <div className="flex items-center gap-3 border-b border-line px-2 py-1">
      <ComposerToolButton title={t("sendPhotos")} disabled={p.busy} onClick={p.onPhoto}>
        <IconPhoto size={24} />
      </ComposerToolButton>
      <ComposerAttachMenu disabled={p.busy} onPickFiles={p.onPickFiles} onPickFolder={p.onPickFolder} />
      <ComposerToolButton title={t("formatToggle")} active={p.formatOn} onClick={p.onToggleFormat}>
        <IconTextFormat size={24} />
      </ComposerToolButton>
      <ComposerToolButton title={t("scheduleThis")} active={p.scheduleOpen} disabled={p.busy} onClick={p.onSchedule}>
        <IconClock size={24} />
      </ComposerToolButton>
      <ComposerToolButton title={p.draftBusy ? t("savingDraft") : t("saveDraft")} disabled={!p.canSubmit} onClick={p.onDraft}>
        <IconFileText size={24} />
      </ComposerToolButton>
      {/* Bộ đếm chỉ có ích khi gần chạm trần */}
      {p.length > p.maxLength * 0.8 && (
        <span className={`ml-auto pr-2 text-[11px] tabular-nums ${p.length > p.maxLength ? "font-bold text-ink" : "text-ink-soft"}`}>
          {t("charCount", { length: p.length, max: p.maxLength })}
        </span>
      )}
    </div>
  );
}
