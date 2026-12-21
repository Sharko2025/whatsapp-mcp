import { useCallback, useEffect, useState } from "react";
import type { StorageRemoveRequest } from "../../../archive-api-types";
import { api, errorText } from "../../../dashboard-api-client";
import { useConfirmDialog } from "../../../shared/confirm-dialog";
import { formatFileSize } from "../../../shared/format-file-size";
import { useSettingsStorageT } from "../../../i18n/settingsStorage.catalog";

const NOTICE_MS = 4_000;

/**
 * Luồng "Xóa dữ liệu" dùng chung cho danh sách hội thoại và lưới file: hỏi máy chủ cái sẽ mất (số file, dung lượng giải phóng,
 * số file dùng chung còn giữ trên ổ), hỏi lại người dùng, rồi xóa FILE - tin nhắn vẫn giữ. Xong thì báo nhỏ ở đáy.
 */
export function useRemoveStoredFiles(onRemoved: () => void) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const { t, tp, lang } = useSettingsStorageT();
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(t);
  }, [notice]);

  const remove = useCallback(
    async (target: StorageRemoveRequest) => {
      setBusy(true);
      try {
        const p = await api.storageRemovePreview(target);
        if (p.files === 0) return setNotice(t("nothingToDelete"));
        const shared = p.shared > 0 ? tp("sharedKept", p.shared) : "";
        const ok = await confirm({
          title: tp("removeTitle", p.files),
          message: t("removeMessage", { size: formatFileSize(p.bytes, lang), shared }),
          confirmLabel: t("deleteData"),
        });
        if (!ok) return;
        const r = await api.storageRemove(target);
        setNotice(tp("removed", r.removed, { size: formatFileSize(r.bytes, lang) }));
        onRemoved();
      } catch (err) {
        setNotice(t("removeFailed", { error: errorText(err) }));
      } finally {
        setBusy(false);
      }
    },
    [confirm, onRemoved, t, tp],
  );

  const overlay = (
    <>
      {confirmDialog}
      {notice && (
        <div role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-[70] flex justify-center px-4 lg:bottom-8">
          <span className="rounded-full bg-ink/85 px-4 py-2 text-[13px] text-surface">{notice}</span>
        </div>
      )}
    </>
  );
  return { remove, busy, overlay };
}
