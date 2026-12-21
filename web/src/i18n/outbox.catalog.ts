import { useT } from "../../../src/shared/i18n/react";
import { defineCatalog } from "../../../src/shared/i18n/translator";
import { en } from "./outbox.en";
import { vi } from "./outbox.vi";

/** Namespace "outbox" của dashboard: từ điển + hook cho màn hình; hàm thuần dùng createTranslator(outboxCatalog, lang) */
export const outboxCatalog = defineCatalog(en, vi);
export const useOutboxT = () => useT(outboxCatalog);
