import { useT } from "../../../src/shared/i18n/react";
import { defineCatalog } from "../../../src/shared/i18n/translator";
import { en } from "./settings.en";
import { vi } from "./settings.vi";

/** Namespace "settings" của dashboard: từ điển + hook cho màn hình; hàm thuần dùng createTranslator(settingsCatalog, lang) */
export const settingsCatalog = defineCatalog(en, vi);
export const useSettingsT = () => useT(settingsCatalog);
