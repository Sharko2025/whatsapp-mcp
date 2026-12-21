import { useCallback, useEffect, useRef, useState } from "react";
import type { SharedAttachment } from "../../archive-api-types";
import { api, errorText } from "../../dashboard-api-client";
import { IconPlay } from "../../shared/action-and-media-icons";
import { unavailableFileLabel } from "../../shared/archive-status-labels";
import { IconChevronDown } from "../../shared/dashboard-icons";
import { useThreadsT } from "../../i18n/threads.catalog";
import { useSharedT } from "../../i18n/shared.catalog";
import { useLoadMoreWhenVisible } from "../../shared/use-load-more-when-visible";
import { useMediaViewer } from "./media-viewer-context";
import { viewerItemFromShared } from "./media-viewer-items";
import { SharedFileRow } from "./thread-shared-file-row";
import { canOpenInNewTab, sameOriginUrl } from "./message-attachment-view";

/** Xem gọn: 8 ảnh (2 hàng lưới) / 4 file; "Xem tất cả" thì tải từng trang 48 mục */
const PREVIEW = { visual: 8, file: 4 } as const;
const PAGE = 48;

/**
 * Một mục của bảng thông tin hội thoại: "Ảnh/Video" (lưới ô vuông) hoặc "File" (danh
 * sách tên + dung lượng + ngày). Bấm tiêu đề để thu gọn / mở; mục chưa tải về hiện trạng thái.
 */
export function ThreadSharedMediaSection({ threadId, kind, timeZone }: { threadId: string; kind: "visual" | "file"; timeZone: string }) {
  const [open, setOpen] = useState(true);
  const { t, fmt } = useThreadsT();
  const shared = useSharedT();
  const [all, setAll] = useState(false);
  const [items, setItems] = useState<SharedAttachment[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  // Chưa tải xong lần đầu thì chưa báo "chưa có" (tránh nháy chữ sai)
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(
    async (offset: number, limit: number) => {
      try {
        const r = await api.threadShared(threadId, { kind, limit, offset });
        setItems((cur) => (offset === 0 ? r.items : [...cur, ...r.items]));
        setTotal(r.total);
        setLoaded(true);
        setError(null);
      } catch (err) {
        setError(errorText(err));
      }
    },
    [threadId, kind],
  );

  useEffect(() => {
    void load(0, PREVIEW[kind]);
  }, [load, kind]);

  const moreRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  useLoadMoreWhenVisible({
    sentinel: moreRef,
    enabled: open && all && !error && items.length < total,
    busy,
    onLoadMore: () => {
      setBusy(true);
      void load(items.length, PAGE).finally(() => setBusy(false));
    },
  });

  const showAll = () => {
    setAll(true);
    void load(0, PAGE);
  };

  return (
    <section className="border-b-8 border-tile px-4 py-3">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between py-1 text-left">
        <span className="text-[15px] font-bold text-ink">
          {kind === "visual" ? t("photosVideos") : t("files")}
          {total > 0 && <span className="ml-1.5 text-[13px] text-ink-soft">({fmt.number(total)})</span>}
        </span>
        <IconChevronDown size={18} className={`text-ink-soft transition-transform ${open ? "" : "-rotate-90"}`} />
      </button>
      {open && (
        <div className="mt-2">
          {error && <p className="text-[12px] text-ink">✕ {error}</p>}
          {!error && loaded && total === 0 && <p className="py-2 text-[13px] text-ink-soft">{kind === "visual" ? t("noPhotosVideos") : t("noFiles")}</p>}
          {kind === "visual" ? (
            <div className="grid grid-cols-4 gap-1">
              {items.map((a) => (
                <VisualTile key={a.id} a={a} />
              ))}
            </div>
          ) : (
            <ul className="space-y-1">
              {items.map((a) => (
                <SharedFileRow key={a.id} a={a} timeZone={timeZone} />
              ))}
            </ul>
          )}
          {items.length < total && !all && (
            <button type="button" onClick={showAll} className="mt-2.5 w-full rounded-md bg-tile py-2 text-[14px] font-bold text-ink hover:bg-line">
              {t("seeAll")}
            </button>
          )}
          {/* Đã bấm Xem tất cả: cuộn tới cuối mục là tự tải trang tiếp */}
          <div ref={moreRef} aria-hidden="true" className="h-px" />
          {busy && <p className="py-1 text-center text-[12px] text-ink-soft">{shared.t("loading")}</p>}
        </div>
      )}
    </section>
  );
}

function VisualTile({ a }: { a: SharedAttachment }) {
  const viewer = useMediaViewer();
  const { t, lang } = useThreadsT();
  const url = a.status === "done" ? sameOriginUrl(a.url) : null;
  const tile = "relative flex aspect-square items-center justify-center overflow-hidden rounded-md bg-tile";
  if (!url) return <div className={`${tile} p-1 text-center text-[10.5px] leading-tight text-ink-soft`}>{unavailableFileLabel(a, lang)}</div>;
  const body =
    a.kind === "video" ? (
      <span className={`${tile} bg-[#2D2926]`}>
        <video src={`${url}#t=0.5`} preload="metadata" muted className="h-full w-full object-cover opacity-80" />
        <span className="absolute flex h-8 w-8 items-center justify-center rounded-full bg-[#2D2926]/60 text-white">
          <IconPlay size={16} />
        </span>
      </span>
    ) : (
      <img src={url} alt={t("photoAlt")} loading="lazy" className="aspect-square w-full rounded-md object-cover" />
    );
  // Bấm ô: mở cửa sổ xem ảnh của hội thoại
  const item = viewer ? viewerItemFromShared(a) : null;
  if (item) {
    return (
      <button type="button" onClick={() => viewer?.open(item)} title={a.kind === "video" ? t("viewVideo") : t("viewPhoto")} className="block w-full">
        {body}
      </button>
    );
  }
  return canOpenInNewTab(a.mime) ? (
    <a href={url} target="_blank" rel="noopener noreferrer" title={t("openOriginalNewTab")} className="block">
      {body}
    </a>
  ) : (
    body
  );
}
