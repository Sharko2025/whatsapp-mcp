import { useT } from "../../../src/shared/i18n/react";
import { defineCatalog } from "../../../src/shared/i18n/translator";
import { en } from "./settingsStorage.en";
import { vi } from "./settingsStorage.vi";

/** Namespace "settingsStorage" của dashboard: từ điển + hook cho màn hình; hàm thuần dùng createTranslator(settingsStorageCatalog, lang) */
export const settingsStorageCatalog = defineCatalog(en, vi);
export const useSettingsStorageT = () => useT(settingsStorageCatalog);
