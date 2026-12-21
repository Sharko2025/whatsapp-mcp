import { useT } from "../../../src/shared/i18n/react";
import { defineCatalog } from "../../../src/shared/i18n/translator";
import { en } from "./layout.en";
import { vi } from "./layout.vi";

export const layoutCatalog = defineCatalog(en, vi);
export const useLayoutT = () => useT(layoutCatalog);
