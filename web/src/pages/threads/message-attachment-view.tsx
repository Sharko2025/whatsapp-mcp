import type { ArchivedMessage, AttachmentInfo } from "../../archive-api-types";
import { useChatT } from "../../i18n/chat.catalog";
import { useSharedT } from "../../i18n/shared.catalog";
import { canOpenInNewTab, sameOriginUrl } from "../../shared/same-origin-media-url";
import { MessageFileCard } from "./message-file-card";
import { MessageVideoTile } from "./message-video-tile";
import { UnavailableAttachment } from "./unavailable-attachment";

/** Tên thay khi file không có tên: khóa ở namespace chat (c) hoặc dashboardShared (s) */
const KIND_LABEL: Record<AttachmentInfo["kind"], ["c", "kindPhoto" | "kindGif" | "kindVoice"] | ["s", "previewVideo" | "previewFile" | "previewSticker"]> = {
  photo: ["c", "kindPhoto"],
  gif: ["c", "kindGif"],
  video: ["s", "previewVideo"],
  voice: ["c", "kindVoice"],
  file: ["s", "previewFile"],
  sticker: ["s", "previewSticker"],
};

/** File gửi kèm mà thật ra là video/âm thanh (vd .mp4 gửi dạng file): phát ngay trong khung chat */
function playableKind(att: AttachmentInfo): "video" | "audio" | null {
  if (att.kind === "video") return "video";
  if (att.kind === "voice") return "audio";
  const mime = att.mime?.toLowerCase() ?? "";
  if (att.kind === "file" && mime.startsWith("video/")) return "video";
  if (att.kind === "file" && mime.startsWith("audio/")) return "audio";
  return null;
}

// Hai hàm kiểm link nằm ở module thuần; xuất lại cho chỗ gọi cũ
export { canOpenInNewTab, sameOriginUrl } from "../../shared/same-origin-media-url";

export function MessageAttachmentView({
  att,
  onMediaLoad,
  onRetried,
  onOpen,
  video = null,
  compact = false,
  flush = false,
}: {
  att: AttachmentInfo;
  onMediaLoad?: () => void;
  /** Vừa bấm Thử lại thành công: khung chat hỏi lại kho sau một lúc */
  onRetried?: () => void;
  /** Mở cửa sổ xem ảnh / video (trong khung chat); không có thì ảnh mở ở thẻ mới như trước */
  onOpen?: () => void;
  /** Thông số video gửi kèm trong tin (thời lượng, tỉ lệ) */
  video?: ArchivedMessage["video"];
  /** Ô vuông nhỏ trong album: file chưa xem được hiện gọn (biểu tượng + chữ ngắn) */
  compact?: boolean;
  /** Ảnh kèm chú thích: ảnh tràn sát mép trên bong bóng (không viền, không bo góc riêng, rộng hết khung) */
  flush?: boolean;
}) {
  const { t } = useChatT();
  const { t: ts } = useSharedT();
  const url = att.status === "done" ? sameOriginUrl(att.url) : null;
  const kindLabel = KIND_LABEL[att.kind];
  const name = att.fileName ?? (kindLabel[0] === "c" ? t(kindLabel[1]) : ts(kindLabel[1]));

  if (!url) return <UnavailableAttachment att={att} name={name} onRetried={onRetried} compact={compact} />;

  if (att.kind === "sticker") {
    // Sticker hiện ảnh nhỏ, không khung
    return <img src={url} alt="Sticker" loading="lazy" onLoad={onMediaLoad} className="h-32 w-32 object-contain" />;
  }

  if (att.kind === "photo" || att.kind === "gif") {
    const img = (
      <img
        src={url}
        alt={name}
        loading="lazy"
        onLoad={onMediaLoad}
        className={
          flush
            ? "block max-h-[420px] w-full bg-[#2D2926]/5 object-cover dark:bg-white/5"
            : "max-h-[360px] max-w-full rounded-lg border border-[#2D2926]/10 bg-bubble object-contain dark:border-white/10"
        }
      />
    );
    if (onOpen) {
      return (
        <button type="button" onClick={onOpen} title={t("viewPhoto")} className={`block cursor-zoom-in ${flush ? "w-full" : ""}`}>
          {img}
        </button>
      );
    }
    return canOpenInNewTab(att.mime) ? (
      <a href={url} target="_blank" rel="noopener noreferrer" title={t("openFullSize")} className="block cursor-zoom-in">
        {img}
      </a>
    ) : (
      img
    );
  }

  // Tin video: ô khung hình đầu + thời lượng + nút phát, bấm mở cửa sổ xem
  if (att.kind === "video" && onOpen) return <MessageVideoTile url={url} video={video} onOpen={onOpen} onMediaLoad={onMediaLoad} />;

  const playable = playableKind(att);
  const player =
    playable === "video" ? (
      <video controls preload="metadata" src={url} onLoadedMetadata={onMediaLoad} className="max-h-80 max-w-full rounded-lg bg-[#2D2926]" />
    ) : playable === "audio" ? (
      <audio controls preload="none" src={url} className="w-64 max-w-full" />
    ) : null;
  // Tin video / tin thoại: chỉ trình phát. File video/âm thanh: trình phát + link tải file gốc
  if (player && att.kind !== "file") return player;

  // File nhạc / video có trình phát ngay phía trên; PDF, ảnh, văn bản bấm thẻ là mở tab mới; loại khác tải về
  const card = <MessageFileCard att={att} url={url} name={name} hasPlayer={!!player} />;
  return player ? (
    <div className="space-y-1.5">
      {player}
      {card}
    </div>
  ) : (
    card
  );
}
