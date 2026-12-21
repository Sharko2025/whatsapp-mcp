import { useT } from "../../../src/shared/i18n/react";
import { defineCatalog } from "../../../src/shared/i18n/translator";
import { en } from "./whatsappAccount.en";
import { vi } from "./whatsappAccount.vi";

/** Namespace "whatsappAccount" của dashboard: từ điển + hook cho màn hình; hàm thuần dùng createTranslator(whatsappAccountCatalog, lang) */
export const whatsappAccountCatalog = defineCatalog(en, vi);
export const useWhatsAppAccountT = () => useT(whatsappAccountCatalog);
