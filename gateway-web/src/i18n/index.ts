import { commonCatalog } from "../../../src/shared/i18n/common";
import { useT } from "../../../src/shared/i18n/react";
import { defineCatalog } from "../../../src/shared/i18n/translator";
import { logCatalog } from "../../../src/gateway/i18n/log-catalog";
import { en as accessEn } from "./access.en";
import { vi as accessVi } from "./access.vi";
import { en as adminEn } from "./admin.en";
import { vi as adminVi } from "./admin.vi";

/** Các namespace của gateway-web; mỗi màn hình gọi hook của namespace mình (thêm namespace: thêm cặp file + một dòng ở đây) */
export const accessCatalog = defineCatalog(accessEn, accessVi);
export const adminCatalog = defineCatalog(adminEn, adminVi);

export const useCommonT = () => useT(commonCatalog);
export const useAccessT = () => useT(accessCatalog);
export const useAdminT = () => useT(adminCatalog);
export const useLogT = () => useT(logCatalog);
