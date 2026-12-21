import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useChatT } from "../../i18n/chat.catalog";
import { IconThumbUp } from "../../shared/message-action-icons";

/** Sáu cảm xúc nhanh của WhatsApp - khớp QUICK_REACTIONS phía server (src/outbox/reaction-sender-loop.ts); mã = chính emoji */
export const QUICK_REACTIONS: Array<{ code: string; emoji: string; label: "reactLike" | "reactLove" | "reactHaha" | "reactWow" | "reactSad" | "reactThanks" }> = [
  { code: "👍", emoji: "👍", label: "reactLike" },
  { code: "❤️", emoji: "❤️", label: "reactLove" },
  { code: "😂", emoji: "😂", label: "reactHaha" },
  { code: "😮", emoji: "😮", label: "reactWow" },
  { code: "😢", emoji: "😢", label: "reactSad" },
  { code: "🙏", emoji: "🙏", label: "reactThanks" },
];
/** Gỡ cảm xúc của mình (WhatsApp: mỗi người một cảm xúc, thả lại đúng cái đang có là gỡ) */
const REMOVE = "";
const BAR_W = 268;
/** Rời chuột khỏi nút / thanh một chút mới đóng, để kịp đưa chuột từ nút lên thanh */
const CLOSE_DELAY_MS = 250;

/** Chỗ đặt thanh cảm xúc: ngay trên nút Thích, giữa theo nút, luôn nằm trong cửa sổ (vị trí cố định, khung chat không cắt) */
function barPosition(btn: DOMRect): CSSProperties {
  const left = Math.min(Math.max(8, btn.left + btn.width / 2 - BAR_W / 2), window.innerWidth - BAR_W - 8);
  return { left, bottom: window.innerHeight - btn.top + 6, width: BAR_W };
}

/**
 * Nút Thích ở góc dưới bong bóng: bấm là thả 👍; rê chuột vào thì hiện thanh 6 cảm xúc phía trên để chọn. Chỉ hiện khi rê
 * vào tin (cha có lớp `group`) hoặc khi thanh đang mở. Mình đã thả cảm xúc (`mine`): nút hiện cảm xúc đó, LUÔN hiện, bấm
 * là GỠ (như WhatsApp: mỗi người một cảm xúc); chọn cảm xúc khác trên thanh là đổi.
 */
export function QuickReactionButton({ onReact, mine = null }: { onReact: (code: string) => void; mine?: (typeof QUICK_REACTIONS)[number] | null }) {
  const [barAt, setBarAt] = useState<CSSProperties | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const { t } = useChatT();
  const like = t("reactLike");
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const keepOpen = () => clearTimeout(closeTimer.current);
  const open = () => {
    keepOpen();
    if (btn.current) setBarAt(barPosition(btn.current.getBoundingClientRect()));
  };
  const closeSoon = () => {
    keepOpen();
    closeTimer.current = setTimeout(() => setBarAt(null), CLOSE_DELAY_MS);
  };
  const react = (code: string) => {
    keepOpen();
    setBarAt(null);
    onReact(code);
  };

  // Cuộn khung chat thì thanh lệch khỏi tin: đóng
  useEffect(() => {
    if (!barAt) return;
    const close = () => setBarAt(null);
    document.addEventListener("scroll", close, true);
    return () => document.removeEventListener("scroll", close, true);
  }, [barAt]);
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  return (
    <span className="relative" onMouseEnter={open} onMouseLeave={closeSoon}>
      <button
        ref={btn}
        type="button"
        onClick={() => react(mine ? REMOVE : "👍")}
        onFocus={open}
        title={mine ? t("reactRemoveTitle", { label: t(mine.label) }) : like}
        aria-label={mine ? t("reactRemoveLabel", { label: t(mine.label) }) : t("reactAdd", { label: like })}
        className={`flex h-6 w-6 items-center justify-center rounded-full border border-[#2D2926]/10 bg-bubble text-chat-time transition-opacity hover:text-brand-500 dark:border-white/10 ${
          barAt || mine ? "opacity-100" : "opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
        }`}
      >
        {mine ? <span className="text-[14px] leading-none">{mine.emoji}</span> : <IconThumbUp size={14} />}
      </button>
      {barAt && (
        <span
          role="menu"
          aria-label={t("reactPick")}
          style={barAt}
          onMouseEnter={keepOpen}
          onMouseLeave={closeSoon}
          className="fixed z-50 flex items-center justify-between rounded-full border border-line bg-surface px-2.5 py-1.5"
        >
          {QUICK_REACTIONS.map((r) => (
            <button
              key={r.code}
              type="button"
              role="menuitem"
              title={t(r.label)}
              aria-label={t("reactAdd", { label: t(r.label) })}
              onClick={() => react(mine?.code === r.code ? REMOVE : r.code)}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[26px] leading-none transition-transform hover:scale-125"
            >
              {r.emoji}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
