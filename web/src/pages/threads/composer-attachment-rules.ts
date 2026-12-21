/**
 * Luật file gửi từ khung soạn tin (khớp máy chủ: src/outbox/dashboard-upload-store.ts + resolve-outbox-files.ts). Nút Gửi hình
 * ảnh chỉ nhận đuôi ảnh jpg, png, webp, gif (gửi dạng ảnh); nút Đính kèm File nhận mọi file. Module thuần.
 */
import type { Lang } from "../../../../src/shared/i18n/lang";
import { txFor } from "../../i18n/cached-translator";
import { composerCatalog } from "../../i18n/composer.catalog";

export type SendAs = "photo" | "file";
export const MAX_FILES_PER_SEND = 10;
export const MAX_FILE_BYTES = 500 * 1024 * 1024;
const PHOTO_EXT = [".jpg", ".jpeg", ".png", ".webp", ".gif"];
/** Cho ô chọn file của nút Gửi hình ảnh */
export const PHOTO_ACCEPT = PHOTO_EXT.join(",");

const extOf = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot).toLowerCase() : "";
};
export const isPhotoName = (name: string) => PHOTO_EXT.includes(extOf(name));

/** Dán / kéo thả: ảnh vào chùm ảnh, file khác thành thẻ file */
export const sendAsForPasted = (name: string): SendAs => (isPhotoName(name) ? "photo" : "file");

/** Dán / kéo thả: mỗi file tự vào chùm ảnh hay thành thẻ file theo đuôi; `already` = số file đã nằm trong khay */
export function pasteProblem(files: Array<{ name: string; size: number }>, already: number, lang: Lang): string | null {
  if (files.length + already > MAX_FILES_PER_SEND) return txFor(composerCatalog, lang).t("tooManyFiles", { max: MAX_FILES_PER_SEND });
  for (const f of files) {
    const problem = pickProblem([f], sendAsForPasted(f.name), lang);
    if (problem) return problem;
  }
  return null;
}

/** Lý do không gửi được các file này (null = gửi được); `already` = số file đã có sẵn trong khay */
export function pickProblem(files: Array<{ name: string; size: number }>, as: SendAs, lang: Lang, already = 0): string | null {
  const { t } = txFor(composerCatalog, lang);
  if (files.length === 0) return t("noFileChosen");
  if (files.length + already > MAX_FILES_PER_SEND) return t("tooManyFiles", { max: MAX_FILES_PER_SEND });
  for (const f of files) {
    if (!extOf(f.name)) return t("noExtension", { name: f.name });
    if (f.size === 0) return t("emptyFile", { name: f.name });
    if (f.size > MAX_FILE_BYTES) return t("fileTooLarge", { name: f.name, mb: MAX_FILE_BYTES / 1048576 });
    if (as === "photo" && !isPhotoName(f.name)) return t("notAPhoto", { name: f.name });
  }
  return null;
}
