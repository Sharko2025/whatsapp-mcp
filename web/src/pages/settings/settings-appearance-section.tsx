import type { ReactNode } from "react";
import { IconMoon, IconSun } from "../../shared/dashboard-icons";
import { useTheme, type ThemeChoice } from "../../shared/use-theme";
import { useSettingsT } from "../../i18n/settings.catalog";

const CHOICES = [
  ["light", "themeLight", "themeLightHint"],
  ["dark", "themeDark", "themeDarkHint"],
  ["system", "themeSystem", "themeSystemHint"],
] as const satisfies ReadonlyArray<readonly [ThemeChoice, string, string]>;

/** Cài đặt > Giao diện: chọn Sáng, Tối hoặc Theo hệ thống (thay cho nút mặt trời / mặt trăng rời trước đây) */
export function AppearanceSection() {
  const { choice, choose } = useTheme();
  const { t } = useSettingsT();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h2 className="text-[18px] font-bold text-ink">{t("menuAppearance")}</h2>
      <div role="radiogroup" aria-label={t("themeMode")} className="divide-y divide-line rounded-xl border border-line bg-surface">
        {CHOICES.map(([value, label, hint]) => (
          <Choice key={value} on={choice === value} onClick={() => choose(value)} icon={value === "dark" ? <IconMoon size={20} /> : <IconSun size={20} />}>
            <span className="block text-[15px] text-ink">{t(label)}</span>
            <span className="block text-[13px] text-ink-soft">{t(hint)}</span>
          </Choice>
        ))}
      </div>
    </div>
  );
}

function Choice({ on, onClick, icon, children }: { on: boolean; onClick: () => void; icon: ReactNode; children: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick} className="flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-tile/60">
      <span className="text-ink-soft">{icon}</span>
      <span className="min-w-0 flex-1">{children}</span>
      <span aria-hidden="true" className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${on ? "border-brand-500" : "border-line"}`}>
        {on && <span className="h-2.5 w-2.5 rounded-full bg-brand-500" />}
      </span>
    </button>
  );
}
