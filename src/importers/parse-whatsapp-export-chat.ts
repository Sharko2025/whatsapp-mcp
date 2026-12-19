/**
 * Đọc file "Xuất đoạn chat" (Export chat) của WhatsApp trên điện thoại - bản iOS và Android, tiếng Anh / tiếng Việt.
 *
 *   iOS:      [19/12/2026, 09:15:02] Lan: Chào bạn
 *             ‎[19/12/2026, 09:16:10] Lan: ‎<attached: 00000012-PHOTO-2026-12-19-09-16-10.jpg>
 *   Android:  19/12/2026, 09:15 - Lan: Chào bạn
 *             19/12/2026, 09:16 - Lan: IMG-20261219-WA0001.jpg (file attached)
 *             12/19/26, 9:15 PM - Lan: <Media omitted>
 *
 * Dòng không bắt đầu bằng ngày giờ là phần tiếp của tin trước (tin nhiều dòng). Dòng có ngày giờ mà không có "Tên: " là
 * thông báo hệ thống (mã hóa đầu cuối, tạo nhóm...). Thứ tự ngày / tháng tự đoán (có số > 12 ở vị trí nào thì đó là
 * ngày); không đoán được thì theo `dateOrder` (mặc định ngày/tháng như ở Việt Nam).
 */
export type ExportEntry = {
  /** Giờ địa phương của điện thoại lúc xuất (chưa đổi múi giờ) */
  local: { y: number; m: number; d: number; h: number; mi: number; s: number };
  /** null = thông báo hệ thống */
  sender: string | null;
  text: string;
  /** File kèm: tên file (có trong gói xuất) hoặc `omitted` (xuất "không kèm phương tiện") */
  attachment: { fileName: string } | { omitted: true } | null;
};

export type ParsedExport = { format: "ios" | "android"; dateOrder: "dmy" | "mdy"; entries: ExportEntry[] };

const MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const TIME = String.raw`(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s?([AaPp])\.?\s?[Mm]\.?)?`;
const DATE = String.raw`(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})`;
const IOS_LINE = new RegExp(String.raw`^\[${DATE},? ${TIME}\] (.*)$`);
const ANDROID_LINE = new RegExp(String.raw`^${DATE},? ${TIME} [-–] (.*)$`);
const OMITTED = /^<(Media omitted|Đã bỏ qua tệp phương tiện|Tệp phương tiện bị bỏ qua)>$|^(image|video|audio|sticker|GIF|document) omitted$|^(hình ảnh|video|âm thanh|nhãn dán|tài liệu) (bị )?bỏ qua$/i;
const IOS_ATTACHED = /<(?:attached|đính kèm): ([^>]+)>/i;
const ANDROID_ATTACHED = /^(.+\.[A-Za-z0-9]{1,5}) \((?:file attached|tệp được đính kèm|đã đính kèm tệp)\)$/i;

type Raw = { a: number; b: number; y: number; h: number; mi: number; s: number; ampm: string | null; rest: string };

export function parseWhatsAppExportChat(content: string, opts: { dateOrder?: "dmy" | "mdy" } = {}): ParsedExport {
  const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/);
  let format: "ios" | "android" | null = null;
  const raws: Array<Raw & { cont: string[] }> = [];
  for (const line0 of lines) {
    const line = line0.replace(MARKS, "");
    const ios = IOS_LINE.exec(line);
    const android = ios ? null : ANDROID_LINE.exec(line);
    const m = ios ?? android;
    if (m && (format === null || format === (ios ? "ios" : "android"))) {
      format ??= ios ? "ios" : "android";
      const year = Number(m[3]);
      raws.push({
        a: Number(m[1]),
        b: Number(m[2]),
        y: year < 100 ? 2000 + year : year,
        h: Number(m[4]),
        mi: Number(m[5]),
        s: m[6] ? Number(m[6]) : 0,
        ampm: m[7] ? m[7].toLowerCase() : null,
        rest: m[8]!,
        cont: [],
      });
    } else if (raws.length) {
      raws.at(-1)!.cont.push(line0.replace(MARKS, ""));
    }
  }
  if (!format) throw new Error("Không nhận ra định dạng file xuất WhatsApp (dòng đầu phải có ngày giờ, vd [19/12/2026, 09:15:02] hoặc 19/12/2026, 09:15 - )");

  const dateOrder = raws.some((r) => r.a > 12) ? "dmy" : raws.some((r) => r.b > 12) ? "mdy" : (opts.dateOrder ?? "dmy");
  const entries = raws.map((r): ExportEntry => {
    const [d, m] = dateOrder === "dmy" ? [r.a, r.b] : [r.b, r.a];
    let h = r.h;
    if (r.ampm === "p" && h < 12) h += 12;
    if (r.ampm === "a" && h === 12) h = 0;
    const colon = r.rest.indexOf(": ");
    const sender = colon > 0 ? r.rest.slice(0, colon).trim() : null;
    const body = [colon > 0 ? r.rest.slice(colon + 2) : r.rest, ...r.cont].join("\n").trim();
    return { local: { y: r.y, m, d, h, mi: r.mi, s: r.s }, sender, ...splitAttachment(body) };
  });
  return { format, dateOrder, entries };
}

function splitAttachment(body: string): Pick<ExportEntry, "text" | "attachment"> {
  if (OMITTED.test(body)) return { text: "", attachment: { omitted: true } };
  const ios = IOS_ATTACHED.exec(body);
  if (ios) return { text: body.replace(ios[0], "").trim(), attachment: { fileName: ios[1]!.trim() } };
  const [first, ...more] = body.split("\n");
  const android = ANDROID_ATTACHED.exec(first!.trim());
  if (android) return { text: more.join("\n").trim(), attachment: { fileName: android[1]!.trim() } };
  return { text: body, attachment: null };
}

/** Giờ địa phương ở múi `timeZone` -> ISO UTC (đúng cả khi múi có giờ mùa hè) */
export function zonedLocalToUtcIso(l: ExportEntry["local"], timeZone: string): string {
  const guess = Date.UTC(l.y, l.m - 1, l.d, l.h, l.mi, l.s);
  const offsetAt = (t: number) => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
        .formatToParts(new Date(t))
        .map((p) => [p.type, p.value]),
    );
    return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second)) - t;
  };
  let t = guess - offsetAt(guess);
  t = guess - offsetAt(t);
  return new Date(t).toISOString();
}
