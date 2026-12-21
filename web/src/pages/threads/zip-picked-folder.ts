import { MAX_FILE_BYTES } from "./composer-attachment-rules";
import { buildStoreZip } from "./zip-store-files";
import type { Lang } from "../../../../src/shared/i18n/lang";
import { txFor } from "../../i18n/cached-translator";
import { composerCatalog } from "../../i18n/composer.catalog";

/**
 * Nút Chọn Thư mục: trình duyệt trả mọi file trong thư mục (kèm đường dẫn tương đối `webkitRelativePath`), kho gói lại
 * thành MỘT file "<tên thư mục>.zip" để gửi như file thường. Thư mục trống / quá trần cỡ thì báo lỗi.
 */
export async function zipPickedFolder(files: File[], lang: Lang): Promise<File> {
  const { t } = txFor(composerCatalog, lang);
  if (files.length === 0) throw new Error(t("folderEmpty"));
  const total = files.reduce((n, f) => n + f.size, 0);
  if (total > MAX_FILE_BYTES) throw new Error(t("folderTooLarge", { mb: MAX_FILE_BYTES / 1048576 }));
  const pathOf = (f: File) => f.webkitRelativePath || f.name;
  const root = pathOf(files[0]!).split("/")[0] || t("folderZipName");
  const entries = await Promise.all(
    files.map(async (f) => ({ name: pathOf(f), data: new Uint8Array(await f.arrayBuffer()), modified: new Date(f.lastModified) })),
  );
  return new File([buildStoreZip(entries)], `${root}.zip`, { type: "application/zip" });
}
