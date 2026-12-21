import type { Lang } from "../../../src/shared/i18n/lang";
import type { ThreadKind } from "../archive-api-types";
import { txFor } from "../i18n/cached-translator";
import { sharedCatalog, useSharedT } from "../i18n/shared.catalog";
import { Badge } from "./ui-bits";

/** Tên hiển thị của hội thoại; kho chưa biết tên (người lạ, nhóm chưa đồng bộ) thì nói rõ. `lang` bỏ trống = tiếng Việt */
export function threadDisplayName(name: string | null | undefined, lang: Lang = "vi"): string {
  return name?.trim() ? name : txFor(sharedCatalog, lang).t("unknownName");
}

/** Nhãn Nhóm / Bạn bè / Người lạ. `isFriend` không có (vd mục hàng đợi) thì chỉ phân nhóm/cá nhân */
export function ThreadKindBadge({ threadType, isFriend }: { threadType: ThreadKind; isFriend?: boolean }) {
  const { t } = useSharedT();
  if (threadType === "group") return <Badge tone="blue" dot={false}>{t("kindGroup")}</Badge>;
  if (isFriend === undefined) return <Badge tone="gray" dot={false}>{t("kindDirect")}</Badge>;
  return isFriend ? (
    <Badge tone="green" dot={false}>{t("kindContact")}</Badge>
  ) : (
    <Badge tone="amber" dot={false}>{t("kindStranger")}</Badge>
  );
}
