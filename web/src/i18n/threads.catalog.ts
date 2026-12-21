import { useT } from "../../../src/shared/i18n/react";
import { defineCatalog } from "../../../src/shared/i18n/translator";
import { en } from "./threads.en";
import { vi } from "./threads.vi";

export const threadsCatalog = defineCatalog(en, vi);
export const useThreadsT = () => useT(threadsCatalog);
