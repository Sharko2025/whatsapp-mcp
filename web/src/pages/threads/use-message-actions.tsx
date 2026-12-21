import { useCallback, useEffect, useMemo, useState } from "react";
import type { ArchivedMessage } from "../../archive-api-types";
import { api, errorText } from "../../dashboard-api-client";
import { useChatT } from "../../i18n/chat.catalog";
import { useConfirmDialog } from "../../shared/confirm-dialog";
import { formatFileSize } from "../../shared/format-file-size";
import { ForwardShareDialog } from "./forward-share-dialog";
import type { MessageActions } from "./message-action-rules";

const NOTICE_MS = 3_500;

/**
 * Trạng thái + thao tác trên tin của một hội thoại: Trả lời (dải trích dẫn ở khung soạn), Chuyển tiếp (hộp Chia sẻ),
 * Copy, Chọn nhiều tin nhắn, Xóa khỏi kho (hộp xác nhận có số tin + dung lượng file sẽ mất). Nick Chỉ đọc vẫn xóa
 * được (chỉ đụng kho trên máy) nhưng không trả lời / chuyển tiếp.
 */
export function useMessageActions({
  readOnly,
  onDeleted,
  initialReplyTarget = null,
}: {
  readOnly: boolean;
  onDeleted: (ids: number[]) => void;
  /** Đổi hội thoại rồi quay lại: tin đang trả lời dở (chỉ giữ trong trang) */
  initialReplyTarget?: ArchivedMessage | null;
}) {
  const [replyTarget, setReplyTarget] = useState<ArchivedMessage | null>(initialReplyTarget);
  /** Tin đang mở hộp Chia sẻ: một tin hay một album (nút Chuyển tiếp) hoặc các tin đang chọn (Chọn nhiều tin nhắn) */
  const [forwardList, setForwardList] = useState<ArchivedMessage[] | null>(null);
  /** null = không ở chế độ Chọn nhiều tin nhắn */
  const [selected, setSelected] = useState<Set<number> | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirmDialog();
  const { t, tp, lang } = useChatT();

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(t);
  }, [notice]);

  const remove = useCallback(
    async (ids: number[]) => {
      try {
        const p = await api.messageDeletePreview(ids);
        if (p.messages === 0) return setNotice(t("noticeGone"));
        const files = p.files > 0 ? tp("deleteFiles", p.files, { size: formatFileSize(p.bytes, lang) }) : "";
        const ok = await confirm({
          title: p.messages === 1 ? t("deleteOneTitle") : t("deleteManyTitle", { count: p.messages }),
          message: t("deleteBody", { files }),
          confirmLabel: t("deleteFromArchive"),
        });
        if (!ok) return;
        const r = await api.messageDelete(ids);
        onDeleted(ids);
        setSelected(null);
        setReplyTarget((cur) => (cur && ids.includes(cur.id) ? null : cur));
        setNotice(tp("deletedNotice", r.deleted, { freed: r.bytes > 0 ? t("deletedFreed", { size: formatFileSize(r.bytes, lang) }) : "" }));
      } catch (err) {
        setNotice(t("deleteFailed", { error: errorText(err) }));
      }
    },
    [confirm, onDeleted, t, tp, lang],
  );

  const actions = useMemo<MessageActions>(
    () => ({
      reply: readOnly ? undefined : setReplyTarget,
      forward: readOnly ? undefined : setForwardList,
      // Cảm xúc hiện trên tin khi listener ghi lại (SSE tải lại); chỉ báo khi hỏng
      react: readOnly
        ? undefined
        : (msg, code) => void api.messageReact(msg.id, code).catch((err: unknown) => setNotice(t("reactFailed", { error: errorText(err) }))),
      copy: (text) =>
        void navigator.clipboard.writeText(text).then(
          () => setNotice(t("copied")),
          () => setNotice(t("copyBlocked")),
        ),
      startSelect: (ids) => setSelected(new Set(ids)),
      remove: (ids) => void remove(ids),
    }),
    [readOnly, remove, t],
  );

  /** Bấm một mục khi đang chọn: chọn cả mục (album = mọi ảnh), bấm lại thì bỏ */
  const toggle = useCallback((ids: number[]) => {
    setSelected((cur) => {
      if (!cur) return cur;
      const next = new Set(cur);
      const on = ids.every((id) => next.has(id));
      for (const id of ids) on ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const overlays = (
    <>
      {confirmDialog}
      {forwardList && (
        <ForwardShareDialog
          messages={forwardList}
          onClose={() => setForwardList(null)}
          onDone={(text) => {
            // Chia sẻ từ Chọn nhiều tin nhắn: xong thì thoát chế độ chọn (đang chọn thì không có nút Chuyển tiếp trên tin)
            setSelected(null);
            setForwardList(null);
            setNotice(text);
          }}
        />
      )}
      {notice && (
        <div role="status" className="pointer-events-none absolute inset-x-0 bottom-24 z-20 flex justify-center px-4">
          <span className="rounded-full bg-ink/85 px-4 py-2 text-[13px] text-surface">{notice}</span>
        </div>
      )}
    </>
  );

  return {
    actions,
    replyTarget,
    cancelReply: () => setReplyTarget(null),
    selected,
    toggle,
    cancelSelect: () => setSelected(null),
    deleteSelected: () => selected && selected.size > 0 && void remove([...selected]),
    /** Chuyển tiếp các tin đang chọn (truyền tin đã tải trong khung chat); nick Chỉ đọc thì không có */
    forwardSelected: readOnly ? undefined : (messages: ArchivedMessage[]) => messages.length > 0 && setForwardList(messages),
    overlays,
  };
}
