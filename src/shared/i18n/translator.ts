import { formatBytes, formatDate, formatDateTime, formatNumber } from "./format.js";
import { interpolate, type Placeholders } from "./interpolate.js";
import { LOCALE, type Lang } from "./lang.js";

/**
 * Một "namespace" dịch = hai object thuần: tiếng Anh (nguồn của khóa) + tiếng Việt cùng khóa.
 *
 *   // xxx.en.ts
 *   export const en = { hello: "Hello {name}", users_one: "{count} user", users_other: "{count} users" } as const;
 *   // xxx.vi.ts
 *   export const vi = { hello: "Chào {name}", users_one: "{count} người dùng", users_other: "{count} người dùng" }
 *     satisfies Record<keyof typeof en, string>;   // thiếu / thừa khóa → tsc báo lỗi
 *   // xxx.ts
 *   export const xxx = defineCatalog(en, vi);
 *
 * `en` nên viết `as const` để kiểu của t() biết tên biến cần truyền ({name}, {count}).
 */
export type Dict = Readonly<Record<string, string>>;
export type Catalog<E extends Dict> = { readonly en: E; readonly vi: { readonly [K in keyof E]: string } };

export function defineCatalog<E extends Dict>(en: E, vi: { readonly [K in keyof E]: string }): Catalog<E> {
  return { en, vi };
}

type VarsFor<S> = S extends string ? ([Placeholders<S>] extends [never] ? Record<string, string | number> : Record<Placeholders<S>, string | number>) : never;
/** Biến bắt buộc khi chuỗi tiếng Anh có `{...}`; không có thì được bỏ qua */
export type TArgs<E extends Dict, K extends keyof E> = [Placeholders<E[K] & string>] extends [never] ? [vars?: VarsFor<E[K]>] : [vars: VarsFor<E[K]>];
/** Khóa có cặp số ít / số nhiều: `x_one` + `x_other` → "x" */
export type PluralBase<E extends Dict> = { [K in keyof E & string]: K extends `${infer B}_other` ? (`${B}_one` extends keyof E ? B : never) : never }[keyof E & string];

export type Translator<E extends Dict> = {
  lang: Lang;
  /** Chuỗi đã dịch, có chèn biến */
  t: <K extends keyof E & string>(key: K, ...args: TArgs<E, K>) => string;
  /** Như t() cho khóa chọn lúc chạy (kiểu là hợp của nhiều khóa): biến không kiểm theo khóa */
  td: (key: keyof E & string, vars?: Record<string, string | number>) => string;
  /** Số ít / số nhiều theo Intl.PluralRules: tp("users", n) dùng users_one / users_other, biến {count} = n đã định dạng */
  tp: <B extends PluralBase<E>>(base: B, count: number, vars?: Record<string, string | number>) => string;
  /** Chuỗi gốc chưa chèn biến (cho bản chèn phần tử React) */
  raw: (key: keyof E & string) => string;
  fmt: {
    number: (n: number, opts?: Intl.NumberFormatOptions) => string;
    date: (v: string | number | Date, opts?: Intl.DateTimeFormatOptions) => string;
    dateTime: (v: string | number | Date, opts?: Intl.DateTimeFormatOptions) => string;
    bytes: (b: number) => string;
  };
};

export function createTranslator<E extends Dict>(catalog: Catalog<E>, lang: Lang): Translator<E> {
  const dict = catalog[lang] as Record<string, string>;
  const raw = (key: string) => dict[key] ?? (catalog.en as Record<string, string>)[key] ?? key;
  const plurals = new Intl.PluralRules(LOCALE[lang]);
  return {
    lang,
    raw,
    t: (key, ...args) => interpolate(raw(key), args[0] as Record<string, string | number> | undefined),
    td: (key, vars) => interpolate(raw(key), vars),
    tp: (base, count, vars) => {
      const form = plurals.select(count) === "one" ? "one" : "other";
      return interpolate(raw(`${base}_${form}`), { count: formatNumber(lang, count), ...vars });
    },
    fmt: {
      number: (n, opts) => formatNumber(lang, n, opts),
      date: (v, opts) => formatDate(lang, v, opts),
      dateTime: (v, opts) => formatDateTime(lang, v, opts),
      bytes: (b) => formatBytes(lang, b),
    },
  };
}
