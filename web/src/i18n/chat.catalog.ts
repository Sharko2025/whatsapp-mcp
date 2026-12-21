import { useT } from "../../../src/shared/i18n/react";
import { defineCatalog } from "../../../src/shared/i18n/translator";
import { en } from "./chat.en";
import { vi } from "./chat.vi";

export const chatCatalog = defineCatalog(en, vi);
export const useChatT = () => useT(chatCatalog);
