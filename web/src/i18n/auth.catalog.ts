import { useT } from "../../../src/shared/i18n/react";
import { defineCatalog } from "../../../src/shared/i18n/translator";
import { en } from "./auth.en";
import { vi } from "./auth.vi";

export const authCatalog = defineCatalog(en, vi);
export const useAuthT = () => useT(authCatalog);
