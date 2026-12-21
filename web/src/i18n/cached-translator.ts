import type { Lang } from "../../../src/shared/i18n/lang";
import { createTranslator, type Catalog, type Dict, type Translator } from "../../../src/shared/i18n/translator";

/**
 * Translator cho hàm thuần (không gọi được hook): `txFor(sharedCatalog, lang).t("today")`. Nhớ sẵn theo (catalog, ngôn
 * ngữ) - danh sách vài trăm dòng gọi mỗi dòng một lần mà mỗi lần dựng Intl.PluralRules mới thì phí.
 */
const cache = new WeakMap<object, Partial<Record<Lang, Translator<Dict>>>>();

export function txFor<E extends Dict>(catalog: Catalog<E>, lang: Lang): Translator<E> {
  let byLang = cache.get(catalog);
  if (!byLang) cache.set(catalog, (byLang = {}));
  return (byLang[lang] ??= createTranslator(catalog, lang) as unknown as Translator<Dict>) as unknown as Translator<E>;
}
