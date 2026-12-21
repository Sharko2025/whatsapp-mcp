import type { ArchivedMessage } from "../../archive-api-types";
import { useChatT } from "../../i18n/chat.catalog";
import { useSharedT } from "../../i18n/shared.catalog";

const BOX = "mb-1.5 block w-full rounded-md border-l-2 border-brand-500 bg-[#2D2926]/[0.04] px-2 py-1 text-left text-[12.5px] dark:bg-white/5";

/**
 * Ô trích dẫn của tin trả lời: tên người gửi tin gốc + nội dung gộp một dòng. Tin gốc có trong
 * kho thì bấm được: nhảy tới tin đó trong khung chat (tô nền một lúc), kể cả khi tin nằm xa chưa tải.
 */
export function MessageQuoteBlock({ quote, onJump }: { quote: ArchivedMessage["quote"]; onJump?: (id: number) => void }) {
  const { t } = useChatT();
  const { t: ts } = useSharedT();
  if (!quote) {
    return (
      <div className={BOX}>
        <span className="italic text-chat-time">{t("quoteUnknown")}</span>
      </div>
    );
  }
  const body = (
    <>
      {/* Tên thật của người gửi tin gốc, kể cả tin của chính mình; chỉ không biết tên mới ghi "Bạn" */}
      <div className="font-bold">{quote.senderName ?? (quote.isSelf ? ts("you") : t("quoteMessage"))}</div>
      {/* Gộp các dòng thành một dòng, dài thì cắt "..." (tin nhiều dòng không còn chỉ thấy dòng đầu) */}
      <div className="truncate text-chat-time">{quote.text.replace(/\s+/g, " ").trim()}</div>
    </>
  );
  const id = quote.id;
  if (id === null || !onJump) {
    return (
      <div className={BOX} title={id === null ? t("quoteMissing") : undefined}>
        {body}
      </div>
    );
  }
  return (
    <button type="button" onClick={() => onJump(id)} title={t("quoteJump")} className={`${BOX} cursor-pointer hover:bg-[#2D2926]/[0.08] dark:hover:bg-white/10`}>
      {body}
    </button>
  );
}
