import { useT } from "../../../src/shared/i18n/react";
import { defineCatalog } from "../../../src/shared/i18n/translator";
import { en } from "./search.en";
import { vi } from "./search.vi";

export const searchCatalog = defineCatalog(en, vi);
export const useSearchT = () => useT(searchCatalog);
