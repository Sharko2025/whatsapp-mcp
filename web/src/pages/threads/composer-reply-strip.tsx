import type { Lang } from "../../../../src/shared/i18n/lang";
import type { ArchivedMessage } from "../../archive-api-types";
import { txFor } from "../../i18n/cached-translator";
import { composerCatalog, useComposerT } from "../../i18n/composer.catalog";
import { useSharedT } from "../../i18n/shared.catalog";
import { IconQuote } from "../../shared/message-action-icons";
import { IconClose } from "../../shared/dashboard-icons";

/** Nhãn của tin không có chữ, dùng trong ô trích dẫn */
const KIND_LABEL: Record<string, "quotePhoto" | "quoteVideo" | "quoteGif" | "quoteSticker" | "quoteVoice"> = {
  photo: "quotePhoto",
  video: "quoteVideo",
  gif: "quoteGif",
  sticker: "quoteSticker",
  voice: "quoteVoice",
};

/** Một dòng tóm tắt tin được trả lời: chữ gộp một dòng; không chữ thì nhãn loại tin / tên file */
export function replyTargetText(msg: ArchivedMessage, lang: Lang): string {
  const text = (msg.link?.title ?? msg.text).replace(/\s+/g, " ").trim();
  if (text) return msg.link ? `[Link] ${text}` : text;
  const { t } = txFor(composerCatalog, lang);
  const att = msg.attachments[0];
  if (!att) return t("quoteMessage");
  const kind = KIND_LABEL[att.kind];
  return att.kind === "file" ? `[File] ${att.fileName ?? ""}`.trim() : kind ? t(kind) : t("quoteMessage");
}

/**
 * Dải "Trả lời <tên>" phía trên ô nhập: cho biết tin sắp gửi sẽ trích dẫn tin nào; bấm X để bỏ trả lời.
 */
export function ComposerReplyStrip({ target, onCancel }: { target: ArchivedMessage; onCancel: () => void }) {
  // Như ô trích dẫn: tên thật cả khi trả lời tin của chính mình, chỉ không biết tên mới ghi "Bạn"
  const { t, tr, lang } = useComposerT();
  const shared = useSharedT();
  const name = target.senderName?.trim() || (target.isSelf ? shared.t("you") : target.senderId);
  return (
    <div className="mx-3 mt-2 flex items-start gap-2 rounded-md border-l-2 border-brand-500 bg-tile px-2.5 py-1.5 text-[12.5px]">
      <IconQuote size={16} className="mt-0.5 shrink-0 text-brand-500" />
      <div className="min-w-0 flex-1">
        <div className="text-ink">
          {tr("replyingTo", { name: <span className="font-bold">{name}</span> })}
        </div>
        <div className="truncate text-ink-soft">{replyTargetText(target, lang)}</div>
      </div>
      <button type="button" onClick={onCancel} title={t("cancelReply")} aria-label={t("cancelReply")} className="rounded p-0.5 text-ink-soft hover:bg-[#2D2926]/5 hover:text-ink dark:hover:bg-white/10">
        <IconClose size={16} />
      </button>
    </div>
  );
}
