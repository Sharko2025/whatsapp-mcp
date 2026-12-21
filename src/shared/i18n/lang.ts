/**
 * Ngôn ngữ giao diện: tiếng Anh (mặc định) hoặc tiếng Việt. Dùng chung cho trình duyệt (web/, gateway-web/) và server
 * (gateway): KHÔNG đụng DOM ở đây.
 *
 * Thứ tự chọn: lựa chọn đã lưu (localStorage `kho.lang`, chép sang cookie `lang` để server đọc) → ngôn ngữ trình duyệt
 * (`vi*` → tiếng Việt) → tiếng Anh. Gateway và dashboard cùng một origin nên một lựa chọn áp cho cả hai.
 */
export type Lang = "en" | "vi";
export const LANGS: readonly Lang[] = ["en", "vi"];
export const DEFAULT_LANG: Lang = "en";
/** Khóa localStorage giữ lựa chọn của người dùng */
export const LANG_STORAGE_KEY = "kho.lang";
/** Cookie chép lựa chọn sang server (trang 403, lỗi JSON, trang đồng ý OAuth) */
export const LANG_COOKIE = "lang";
/** Locale cho Intl (ngày giờ, số) */
export const LOCALE: Record<Lang, string> = { en: "en-GB", vi: "vi-VN" };
/** Tên hiển thị ở nút chọn ngôn ngữ (luôn viết bằng chính ngôn ngữ đó) */
export const LANG_LABEL: Record<Lang, string> = { en: "English", vi: "Tiếng Việt" };

export function isLang(v: unknown): v is Lang {
  return v === "en" || v === "vi";
}

const prefersVietnamese = (tags: readonly string[]) => tags.some((t) => t.trim().toLowerCase().startsWith("vi"));

/** Trình duyệt: lựa chọn đã lưu → navigator.languages có `vi*` → tiếng Anh */
export function detectLang(stored: string | null | undefined, navigatorLanguages: readonly string[] | null | undefined): Lang {
  if (isLang(stored)) return stored;
  return prefersVietnamese(navigatorLanguages ?? []) ? "vi" : DEFAULT_LANG;
}

/** Đọc một cookie từ header Cookie (không giải mã gì ngoài decodeURIComponent) */
function cookieValue(cookieHeader: string, name: string): string | null {
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0 || part.slice(0, eq).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(eq + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Server: cookie `lang` → Accept-Language. Chỉ xét ngôn ngữ ĐƯỢC ƯU TIÊN NHẤT có q > 0 ("vi" / "vi-VN" → tiếng Việt),
 * còn lại tiếng Anh.
 */
export function langFromRequest(cookieHeader: string | null | undefined, acceptLanguage: string | null | undefined): Lang {
  const fromCookie = cookieHeader ? cookieValue(cookieHeader, LANG_COOKIE) : null;
  if (isLang(fromCookie)) return fromCookie;
  const ranked = (acceptLanguage ?? "")
    .split(",")
    .map((item, i) => {
      const [tag = "", ...params] = item.trim().split(";");
      const q = params.map((p) => /^\s*q\s*=\s*([\d.]+)\s*$/.exec(p)?.[1]).find((x) => x !== undefined);
      return { tag: tag.trim(), q: q === undefined ? 1 : Number(q), i };
    })
    .filter((x) => x.tag && x.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i);
  return ranked[0] && prefersVietnamese([ranked[0].tag]) ? "vi" : DEFAULT_LANG;
}

/** Giá trị document.cookie để chép lựa chọn sang server (1 năm, cả origin) */
export function langCookie(lang: Lang): string {
  return `${LANG_COOKIE}=${lang}; Path=/; SameSite=Lax; Max-Age=31536000`;
}
