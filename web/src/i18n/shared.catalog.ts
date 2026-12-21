import { useT } from "../../../src/shared/i18n/react";
import { defineCatalog } from "../../../src/shared/i18n/translator";
import { en } from "./shared.en";
import { vi } from "./shared.vi";

/** Namespace chữ của web/src/shared/* (xem shared.en.ts); hàm thuần dùng `txFor(sharedCatalog, lang)` */
export const sharedCatalog = defineCatalog(en, vi);
export const useSharedT = () => useT(sharedCatalog);
