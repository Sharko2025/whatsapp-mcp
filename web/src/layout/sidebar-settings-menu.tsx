import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconDatabase } from "../shared/action-and-media-icons";
import { useLayoutT } from "../i18n/layout.catalog";
import { IconCheck, IconChevronDown, IconGear, IconGlobe, IconLogout, IconSun, IconUsers } from "../shared/dashboard-icons";
import { LangSwitch } from "../shared/lang-switch";
import { useTheme, type ThemeChoice } from "../shared/use-theme";
import { useDashboardShell } from "./dashboard-shell-context";

const THEMES: Array<[ThemeChoice, "themeLight" | "themeDark" | "themeSystem"]> = [
  ["light", "themeLight"],
  ["dark", "themeDark"],
  ["system", "themeSystem"],
];

/**
 * Nút bánh răng ở đáy thanh bên + menu: Thông tin tài khoản, Cài đặt, Dữ liệu (Đồng bộ và sao lưu, Quản lý dữ
 * liệu) - đều mở cửa sổ Cài đặt đúng mục -, Giao diện (Sáng / Tối / Theo hệ thống), Ngôn ngữ (English | Tiếng Việt, đổi ngay
 * tại chỗ, menu không đóng), Đăng xuất (khỏi dashboard).
 * `variant`: "rail" = cột xanh màn rộng (menu mở lên trên, sang phải); "tab" = thanh đáy màn hẹp (menu mở lên trên, canh phải).
 */
export function SidebarSettingsMenu({ variant, onLogout, children }: { variant: "rail" | "tab"; onLogout: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState<"data" | "theme" | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const { openSettings, me } = useDashboardShell();
  const { choice, choose } = useTheme();
  const { t } = useLayoutT();

  useEffect(() => {
    if (!open) return;
    const close = () => (setOpen(false), setSub(null));
    const onDown = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const run = (f: () => void) => () => {
    setOpen(false);
    setSub(null);
    f();
  };

  return (
    <div ref={wrap} className={variant === "tab" ? "relative flex flex-1" : "relative"}>
      <button
        type="button"
        onClick={() => (setOpen((v) => !v), setSub(null))}
        aria-expanded={open}
        aria-haspopup="menu"
        title={t("settings")}
        aria-label={t("settings")}
        className={
          variant === "rail"
            ? `relative flex h-12 w-12 items-center justify-center rounded-lg transition-colors ${open ? "bg-white text-[#0031A7]" : "text-white hover:bg-white/15"}`
            : `relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] ${open ? "text-brand-500" : "text-ink-soft"}`
        }
      >
        {children}
      </button>
      {open && (
        <div
          role="menu"
          className={`absolute z-50 w-64 rounded-xl border border-line bg-surface py-1.5 text-[15px] text-ink ${
            variant === "rail" ? "bottom-0 left-full ml-2" : "bottom-full right-1 mb-2"
          }`}
        >
          {/* Chế độ gateway: email Google đang đăng nhập (Đăng xuất bên dưới là đăng xuất Google) */}
          {me.userEmail && (
            <div className="mx-3 mb-1 truncate border-b border-line px-1 pb-2 pt-1 text-[12.5px] text-ink-soft" title={me.userEmail}>
              {me.userEmail}
            </div>
          )}
          <Item icon={<IconUsers size={19} />} onClick={run(() => openSettings("account"))}>
            {t("accountInfo")}
          </Item>
          <Item icon={<IconGear size={19} />} onClick={run(() => openSettings("send"))}>
            {t("settings")}
          </Item>
          <div className="mx-3 my-1 border-t border-line" />
          <div className="relative">
            <Item icon={<IconDatabase size={19} />} chevron active={sub === "data"} onClick={() => setSub(sub === "data" ? null : "data")}>
              {t("data")}
            </Item>
            {sub === "data" && (
              <Sub variant={variant}>
                <Item onClick={run(() => openSettings("sync"))}>{t("syncBackup")}</Item>
                <Item onClick={run(() => openSettings("data"))}>{t("manageData")}</Item>
              </Sub>
            )}
          </div>
          <div className="relative">
            <Item icon={<IconSun size={19} />} chevron active={sub === "theme"} onClick={() => setSub(sub === "theme" ? null : "theme")}>
              {t("appearance")}
            </Item>
            {sub === "theme" && (
              <Sub variant={variant}>
                {THEMES.map(([value, labelKey]) => (
                  <Item key={value} onClick={run(() => choose(value))} trailing={choice === value ? <IconCheck size={16} className="text-brand-500" /> : null}>
                    {t(labelKey)}
                  </Item>
                ))}
              </Sub>
            )}
          </div>
          {/* Ngôn ngữ: hai nút English | Tiếng Việt ngay trong menu (đổi tại chỗ, không đóng menu) */}
          <div className="flex items-center gap-3 px-4 py-2" title={t("language")}>
            <span className="text-ink-soft">
              <IconGlobe size={19} />
            </span>
            <LangSwitch size="md" className="min-w-0 flex-1" />
          </div>
          <div className="mx-3 my-1 border-t border-line" />
          <Item icon={<IconLogout size={19} />} danger onClick={run(onLogout)}>
            {t("signOut")}
          </Item>
        </div>
      )}
    </div>
  );
}

/**
 * Menu con: màn rộng mở sang phải, canh ĐÁY theo mục cha và mọc lên trên (nút bánh răng luôn ở đáy màn hình, canh
 * đỉnh thì menu con của mục dưới cùng bị cắt); màn hẹp hiện ngay dưới mục cha (thụt vào).
 */
function Sub({ variant, children }: { variant: "rail" | "tab"; children: ReactNode }) {
  return variant === "rail" ? (
    <div role="menu" className="absolute -bottom-1.5 left-full ml-2 w-56 rounded-xl border border-line bg-surface py-1.5">
      {children}
    </div>
  ) : (
    <div role="menu" className="ml-6 border-l border-line">
      {children}
    </div>
  );
}

function Item({
  icon,
  chevron = false,
  active = false,
  danger = false,
  trailing,
  onClick,
  children,
}: {
  icon?: ReactNode;
  chevron?: boolean;
  active?: boolean;
  danger?: boolean;
  trailing?: ReactNode;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-tile ${active ? "bg-tile" : ""} ${danger ? "font-bold text-ink" : ""}`}
    >
      {icon && <span className={danger ? "" : "text-ink-soft"}>{icon}</span>}
      <span className="min-w-0 flex-1">{children}</span>
      {trailing}
      {chevron && <IconChevronDown size={16} className="-rotate-90 text-ink-soft" />}
    </button>
  );
}
