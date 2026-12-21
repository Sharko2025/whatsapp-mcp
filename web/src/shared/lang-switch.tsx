import { commonCatalog } from "../../../src/shared/i18n/common";
import { LANG_LABEL, LANGS } from "../../../src/shared/i18n/lang";
import { useT } from "../../../src/shared/i18n/react";

/**
 * Chọn ngôn ngữ "English | Tiếng Việt" (như trang gateway): đổi ngay không tải lại trang, nhớ trong localStorage
 * `kho.lang` + cookie `lang`. Mỗi lựa chọn viết bằng chính ngôn ngữ đó (lang=...) để trình đọc màn hình đọc đúng.
 */
export function LangSwitch({ className = "", size = "sm" }: { className?: string; size?: "sm" | "md" }) {
  const { t, lang, setLang } = useT(commonCatalog);
  return (
    <div role="group" aria-label={t("language")} className={`flex items-center gap-1 ${size === "md" ? "text-[14px]" : "text-[12.5px]"} ${className}`}>
      {LANGS.map((l, i) => (
        <span key={l} className="flex items-center gap-1">
          {i > 0 && (
            <span aria-hidden="true" className="text-line">
              |
            </span>
          )}
          <button
            type="button"
            lang={l}
            aria-pressed={lang === l}
            onClick={() => setLang(l)}
            className={`rounded px-1 py-0.5 ${lang === l ? "font-bold text-brand-500" : "text-ink-soft hover:text-ink hover:underline"}`}
          >
            {LANG_LABEL[l]}
          </button>
        </span>
      ))}
    </div>
  );
}
