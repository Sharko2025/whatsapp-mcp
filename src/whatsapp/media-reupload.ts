/**
 * Tải media; máy chủ WhatsApp từ chối (link hết hạn sau khoảng 2 tuần) thì xin ĐIỆN THOẠI gửi file lên lại rồi tải lần
 * nữa - như WhatsApp Web khi bấm vào ảnh cũ. Baileys tự xin lại chỉ khi máy chủ trả 404 / 410; link hết hạn thường trả mã
 * khác (403...), nên file cũ trong đợt lịch sử từng hỏng hết. Ở đây xin lại với mọi lỗi 4xx của bước tải.
 *
 * Mỗi lần xin lại bắt điện thoại tải file lên: giãn nhịp (`minIntervalMs` giữa hai lần xin) để giống người bấm xem ảnh cũ,
 * không dội cả trăm yêu cầu một lúc. Điện thoại báo không còn file (đã xóa) thì Baileys ném lỗi mã 404: nơi gọi đóng
 * `expired`.
 */
export type ReuploadPacer = { lastAt: number };

export function httpStatusOf(err: unknown): number | null {
  const e = err as { output?: { statusCode?: unknown }; status?: unknown; statusCode?: unknown } | null;
  const s = e?.output?.statusCode ?? e?.status ?? e?.statusCode;
  return typeof s === "number" ? s : null;
}

/** Lỗi bước tải đáng xin điện thoại gửi lại: máy chủ media trả 4xx (trừ 400 = yêu cầu sai, xin lại cũng vậy) */
export const needsReupload = (err: unknown) => {
  const s = httpStatusOf(err);
  return s !== null && s > 400 && s < 500;
};

export async function downloadWithReupload<M, R>(o: {
  message: M;
  download: (m: M) => Promise<R>;
  reupload: (m: M) => Promise<M>;
  pacer: ReuploadPacer;
  minIntervalMs: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}): Promise<R> {
  try {
    return await o.download(o.message);
  } catch (err) {
    if (!needsReupload(err)) throw err;
  }
  const now = o.now ?? Date.now;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const wait = o.pacer.lastAt + o.minIntervalMs - now();
  if (wait > 0) await sleep(wait);
  o.pacer.lastAt = now();
  const fresh = await o.reupload(o.message);
  return o.download(fresh);
}
