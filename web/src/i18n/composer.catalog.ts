import { useT } from "../../../src/shared/i18n/react";
import { defineCatalog } from "../../../src/shared/i18n/translator";
import { en } from "./composer.en";
import { vi } from "./composer.vi";

export const composerCatalog = defineCatalog(en, vi);
export const useComposerT = () => useT(composerCatalog);
