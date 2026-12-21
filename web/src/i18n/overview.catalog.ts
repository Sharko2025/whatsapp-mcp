import { useT } from "../../../src/shared/i18n/react";
import { defineCatalog } from "../../../src/shared/i18n/translator";
import { en } from "./overview.en";
import { vi } from "./overview.vi";

/** Namespace "overview" của dashboard: từ điển + hook cho màn hình; hàm thuần dùng createTranslator(overviewCatalog, lang) */
export const overviewCatalog = defineCatalog(en, vi);
export const useOverviewT = () => useT(overviewCatalog);
