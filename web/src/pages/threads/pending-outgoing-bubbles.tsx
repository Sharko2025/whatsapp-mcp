import { IconClock } from "../../shared/action-and-media-icons";
import { IconClose } from "../../shared/dashboard-icons";
import { replyTargetText } from "./composer-reply-strip";
import { RichMessageText } from "./rich-message-text";
import type { PendingOutgoing } from "./use-pending-outgoing";
import { useComposerT } from "../../i18n/composer.catalog";
import { useSharedT } from "../../i18n/shared.catalog";

/**
 * Bong bóng tạm của tin vừa gõ trên dashboard, cuối khung chat: hiện ngay khi bấm gửi, mờ nhẹ + đồng hồ nhỏ
 * trong lúc chờ daemon gửi; tin thật vào kho thì thay chỗ. Gửi hỏng thì báo đỏ kèm lý do, bấm X để bỏ.
 */
export function PendingOutgoingBubbles({ items, onDismiss }: { items: PendingOutgoing[]; onDismiss: (id: number) => void }) {
  const { t, lang } = useComposerT();
  const shared = useSharedT();
  return (
    <>
      {items.map((p) => (
        <div key={p.item.id} className="mt-1 flex justify-end">
          <div className="flex min-w-0 max-w-[85%] flex-col items-end lg:max-w-[78%]">
            <div
              className={`min-w-0 max-w-full rounded-lg border px-3.5 py-2.5 text-[15px] leading-[1.5] text-chat-ink ${
                p.failed ? "border-brand-200 bg-brand-50" : "border-bubble-self-line bg-bubble-self opacity-75"
              }`}
            >
              {p.quote && (
                <div className="mb-1.5 rounded-md border-l-2 border-brand-500 bg-[#2D2926]/[0.04] px-2 py-1 text-[12.5px] dark:bg-white/5">
                  <div className="font-bold">{p.quote.senderName?.trim() || (p.quote.isSelf ? shared.t("you") : t("quoteMessage"))}</div>
                  <div className="truncate text-chat-time">{replyTargetText(p.quote, lang)}</div>
                </div>
              )}
              <RichMessageText text={p.text} styles={p.styles} />
              {!p.failed && (
                <div className="mt-1 flex justify-end text-chat-time" title={t("pendingSending")}>
                  <IconClock size={12} />
                </div>
              )}
            </div>
            {p.failed && (
              <div className="mt-1 flex items-center gap-1 text-[12px] text-ink">
                <span className="[overflow-wrap:anywhere]">{t("pendingFailed", { error: p.failed })}</span>
                <button type="button" onClick={() => onDismiss(p.item.id)} aria-label={t("dismissFailed")} className="rounded p-0.5 hover:bg-brand-100">
                  <IconClose size={13} />
                </button>
              </div>
            )}
          </div>
        </div>
      ))}
    </>
  );
}
