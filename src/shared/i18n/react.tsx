import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { interpolateParts } from "./interpolate.js";
import { detectLang, isLang, langCookie, LANG_STORAGE_KEY, type Lang } from "./lang.js";
import { createTranslator, type Catalog, type Dict, type Translator } from "./translator.js";

/**
 * React cho web/ và gateway-web/: một LangProvider ở gốc app giữ ngôn ngữ đang chọn; mỗi màn hình gọi useT(catalog) với
 * namespace của mình. Đổi ngôn ngữ: vẽ lại ngay (không tải lại trang), lưu localStorage, chép sang cookie `lang`, đặt
 * <html lang>. Tab khác cùng origin đổi thì tab này đổi theo (sự kiện storage).
 */
type LangState = { lang: Lang; setLang: (l: Lang) => void };
const LangContext = createContext<LangState | null>(null);

function readStored(): string | null {
  try {
    return window.localStorage.getItem(LANG_STORAGE_KEY);
  } catch {
    return null; // localStorage bị chặn: vẫn chạy, chỉ không nhớ
  }
}

export function initialLang(): Lang {
  return detectLang(readStored(), typeof navigator === "undefined" ? [] : navigator.languages);
}

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    // Đã chọn từ trước: bảo đảm cookie khớp (vd cookie hết hạn / bị xóa)
    const stored = readStored();
    if (isLang(stored)) document.cookie = langCookie(stored);
    const onStorage = (e: StorageEvent) => {
      if (e.key === LANG_STORAGE_KEY && isLang(e.newValue)) setLangState(e.newValue);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setLang = useCallback((l: Lang) => {
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, l);
    } catch {
      /* chế độ riêng tư: vẫn đổi trong phiên này */
    }
    document.cookie = langCookie(l);
    setLangState(l);
  }, []);

  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

/** Ngôn ngữ hiện tại + đổi ngôn ngữ (không cần namespace) */
export function useLang(): LangState {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error("useLang/useT phải nằm trong <LangProvider>");
  return ctx;
}

export type ReactTranslator<E extends Dict> = Translator<E> & {
  setLang: (l: Lang) => void;
  /** Như t() nhưng biến có thể là phần tử React (vd <b>{email}</b>) */
  tr: (key: keyof E & string, vars: Record<string, ReactNode>) => ReactNode;
};

/** `const { t, tr, tp, fmt, lang, setLang } = useT(adminCatalog)` */
export function useT<E extends Dict>(catalog: Catalog<E>): ReactTranslator<E> {
  const { lang, setLang } = useLang();
  return useMemo(() => {
    const tx = createTranslator(catalog, lang);
    const tr = (key: keyof E & string, vars: Record<string, ReactNode>): ReactNode =>
      interpolateParts(tx.raw(key), vars).map((part, i) => <Fragment key={i}>{part}</Fragment>);
    return { ...tx, setLang, tr };
  }, [catalog, lang, setLang]);
}
