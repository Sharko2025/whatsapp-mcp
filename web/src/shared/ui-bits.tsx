import type { ReactNode } from "react";
import { LOCALE, type Lang } from "../../../src/shared/i18n/lang";
import { useSharedT } from "../i18n/shared.catalog";
import type { IconFn } from "./dashboard-icons";

/** Mảnh UI dùng chung theo mẫu dự án zalo-agent: badge trạng thái (tint + ký hiệu), stat card, panel, tile, nút */

export type BadgeTone = "blue" | "gray" | "green" | "red" | "amber";

/**
 * Lớp nút dùng lại - chép tay từng chỗ thì sớm muộn lệch padding/màu giữa các
 * trang. Cỡ và kiểu tách riêng: nối thêm `px-3` vào sau một chuỗi đã có `px-4`
 * KHÔNG đè được (Tailwind xếp thứ tự CSS theo utility, không theo thứ tự chữ
 * trong className), nên đổi cỡ phải qua tham số chứ không nối chuỗi.
 */
const BTN_BASE =
  "inline-flex items-center justify-center gap-1.5 rounded-lg text-[14px] font-bold disabled:cursor-not-allowed disabled:opacity-50";
const BTN_KIND = {
  primary: "bg-brand-500 text-white dark:text-[#2D2926] hover:bg-brand-600",
  secondary: "border border-line bg-surface text-ink hover:bg-tile",
  /** Nút bật/tắt đang ở trạng thái bật (vd "Hẹn giờ" khi khung hẹn giờ đang mở) */
  selected: "border border-brand-500 bg-brand-50 text-brand-700",
  /** Bảng màu Pebsteel không có đỏ: nút xóa nền Pantone Black, nhãn luôn ghi rõ "Xóa..." */
  danger: "bg-ink text-surface hover:bg-ink/85",
};
const BTN_SIZE = { sm: "px-3 py-1.5", md: "px-4 py-2", lg: "px-4 py-2.5" };

export function btnClass(kind: keyof typeof BTN_KIND, size: keyof typeof BTN_SIZE = "md"): string {
  return `${BTN_BASE} ${BTN_KIND[kind]} ${BTN_SIZE[size]}`;
}

export const BTN_PRIMARY = btnClass("primary");
export const BTN_SECONDARY = btnClass("secondary");
export const BTN_DANGER = btnClass("danger");
export const BTN_ICON =
  "inline-flex items-center justify-center rounded-lg p-1.5 text-ink-soft hover:bg-tile hover:text-ink disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Núm gạt bật/tắt. `inline-block` là bắt buộc: span mặc định là inline, mà
 * width/height KHÔNG áp dụng cho inline element - đặt trong nút thường là co về 0.
 */
export function ToggleKnob({ on, tone = "blue" }: { on: boolean; tone?: "blue" | "red" }) {
  const onColor = tone === "red" ? "bg-ink" : "bg-brand-500";
  return (
    <span
      className={`relative inline-block h-5 w-9 shrink-0 rounded-full transition-colors ${on ? onColor : "bg-brand-200 dark:bg-slate-600"}`}
    >
      <span
        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`}
      />
    </span>
  );
}

export function Badge({ tone, dot = true, children }: { tone: BadgeTone; dot?: boolean; children: ReactNode }) {
  // Bảng màu Pebsteel không có xanh lá/vàng/đỏ: trạng thái = chữ đen trên tint xanh + ký hiệu (✓ ▲ ✕), không dựa vào màu
  const tones: Record<BadgeTone, { chip: string; dot?: string; mark?: string }> = {
    blue: { chip: "bg-brand-50 text-brand-700 border-brand-100", dot: "bg-brand-500" },
    gray: { chip: "bg-tile text-ink-soft border-line", dot: "bg-ink-soft" },
    green: { chip: "bg-brand-50 text-ink border-brand-100", mark: "✓" },
    amber: { chip: "bg-brand-100 text-ink border-brand-200", mark: "▲" },
    red: { chip: "bg-brand-100 text-ink border-brand-200", mark: "✕" },
  };
  const t = tones[tone];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[12px] font-bold ${t.chip}`}
    >
      {dot && t.dot && <span className={`h-1.5 w-1.5 rounded-full ${t.dot}`} />}
      {dot && t.mark && (
        <span aria-hidden="true" className="text-[10px] leading-none">
          {t.mark}
        </span>
      )}
      {children}
    </span>
  );
}

/** Stat card: icon box góc trên, label nhỏ, số to, dòng phụ */
export function StatCard({ icon: Icon, label, value, sub }: { icon: IconFn; label: string; value: string; sub?: ReactNode }) {
  return (
    <div className="gc-card flex flex-col p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-tile text-ink">
          <Icon size={17} />
        </span>
        <div className="min-w-0">
          <div className="text-[13px] leading-tight text-ink-soft">{label}</div>
          <div className="mt-1 text-[26px] font-bold leading-none text-ink">{value}</div>
          {sub && <div className="mt-1.5 text-[12px] text-ink-soft">{sub}</div>}
        </div>
      </div>
    </div>
  );
}

// Panel lớn có header (icon, tiêu đề, slot phải): tách ra section-card.tsx, giữ tên xuất ở đây cho các trang cũ
export { SectionCard } from "./section-card";

/** Tile nhỏ: label + value (+ gợi ý). Giá trị đứng trên mô tả - mắt bắt số trước. */
export function InfoTile({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="gc-tile min-w-0">
      <div className="text-[12px] text-ink-soft">{label}</div>
      <div className="mt-0.5 break-words text-[15px] font-bold text-ink">{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-ink-soft/80">{hint}</div>}
    </div>
  );
}

export type AvatarSize = "3xs" | "2xs" | "xs" | "sm" | "md" | "chat" | "lg" | "intro" | "xl";
export const AVATAR_SIZE_CLASS: Record<AvatarSize, string> = {
  // Từng ô trong avatar ghép nhỏ của thông báo nhiều người (khung 26px)
  "3xs": "h-[14px] w-[14px] text-[6px]",
  // Avatar nhỏ trong thông báo giữa khung chat ("X được Y thêm vào nhóm")
  "2xs": "h-[18px] w-[18px] text-[8px]",
  xs: "h-7 w-7 text-[10px]",
  sm: "h-7 w-7 text-[11px]",
  md: "h-9 w-9 text-[13px]",
  // Avatar người gửi cạnh tin trong khung chat - 40px
  chat: "h-10 w-10 text-[14px]",
  lg: "h-12 w-12 text-[16px]",
  // Lưới thành viên ở thẻ đầu nhóm (đầu khung chat)
  intro: "h-14 w-14 text-[18px]",
  xl: "h-20 w-20 text-[26px]",
};

/** Hai chữ cái đầu: "Khúc Mẫn" -> "KM", "Lan" -> "L"; bỏ từ không có chữ/số ("Tôi (demo)" -> "TD") */
function initialsOf(name: string): string {
  const words = name
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean);
  const first = [...(words[0] ?? "?")][0] ?? "?";
  const last = words.length > 1 ? ([...words[words.length - 1]!][0] ?? "") : "";
  return (first + last).toUpperCase();
}

/**
 * Avatar tròn chữ cái đầu, nền đặc theo các tông xanh Pebsteel (không gradient) - màu sinh từ chuỗi để ổn định
 * giữa các lần render. Chữ trắng chỉ trên xanh 70-100%, chữ đen trên tint 50% trở xuống.
 */
export function InitialAvatar({ name, seed, size = "md" }: { name: string; seed: string; size?: AvatarSize }) {
  const palette = [
    "bg-[#0031A7] text-white",
    "bg-[#99ADDC] text-[#2D2926]",
    "bg-[#335AB9] text-white",
    "bg-[#CCD6ED] text-[#2D2926]",
    "bg-[#4C6FC1] text-white",
    "bg-[#B2C1E5] text-[#2D2926]",
  ];
  const hash = [...seed].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  return (
    <span
      className={`flex ${AVATAR_SIZE_CLASS[size]} shrink-0 items-center justify-center rounded-full font-bold ${palette[hash % palette.length]}`}
    >
      {initialsOf(name)}
    </span>
  );
}

export function LoadingText({ text }: { text?: string }) {
  const { t } = useSharedT();
  return <p className="animate-pulse py-6 text-center text-[14px] text-ink-soft">{text ?? t("loading")}</p>;
}

/** Khung lỗi: chữ đen trên tint xanh kèm ký hiệu ✕ (bảng màu Pebsteel không có đỏ), có nút thử lại tùy chọn */
export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useSharedT();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-[13px] text-ink">
      <span className="min-w-0 break-words">
        <span aria-hidden="true" className="mr-1.5 font-bold">✕</span>
        {message}
      </span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="font-bold underline underline-offset-2">
          {t("retry")}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ text }: { text: string }) {
  return <p className="py-10 text-center text-[14px] text-ink-soft/70">{text}</p>;
}

/** Số theo ngôn ngữ (vi: 1.234, en: 1,234). `lang` bỏ trống = tiếng Việt; component nên dùng `fmt.number` của useT */
export function formatNumber(n: number, lang: Lang = "vi"): string {
  return n.toLocaleString(LOCALE[lang]);
}
