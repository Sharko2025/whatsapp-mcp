import { useT } from "../../../src/shared/i18n/react";
import { defineCatalog } from "../../../src/shared/i18n/translator";
import { en } from "./settingsMcp.en";
import { vi } from "./settingsMcp.vi";

/** Namespace "settingsMcp" của dashboard: từ điển + hook cho màn hình; hàm thuần dùng createTranslator(settingsMcpCatalog, lang) */
export const settingsMcpCatalog = defineCatalog(en, vi);
export const useSettingsMcpT = () => useT(settingsMcpCatalog);
