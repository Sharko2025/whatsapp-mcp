/**
 * Ẩn danh sự kiện WhatsApp thật (bản ghi nhật ký thô) để làm fixture cho test L1 - fixture được commit vào repo
 * CÔNG KHAI nên cách làm là CHẶN MẶC ĐỊNH: mọi chuỗi đều bị thay, chỉ vài khóa cấu trúc (mimetype, kind...) giữ nguyên.
 * Khóa lạ chưa từng thấy cũng bị thay, không bao giờ lọt.
 *
 * - JID (số, LID, nhóm): đổi nhất quán sang số giả, giữ đuôi (@s.whatsapp.net / @lid / @g.us) và :thiết-bị - tin trả
 *   lời, nhắc tên, cảm xúc vẫn trỏ đúng nhau.
 * - Mã tin (key.id, stanzaId...): đổi nhất quán sang mã giả.
 * - Chữ (tin, tên, chú thích, tên file, link...): chữ cái -> x/X, chữ số -> 0 (trừ "@<số>" của người đã biết: đổi sang
 *   số giả tương ứng, để test nhắc tên còn khớp); giữ khoảng trắng, dấu câu, ký hiệu định dạng *_~`, emoji.
 * - vCard: giữ tên trường (BEGIN, TEL, waid=...), ẩn giá trị.
 * - Bytes (Buffer của BufferJSON: khóa media, ảnh nhỏ, hash): thay bằng 0.
 * - Mốc thời gian: dời cả loạt về quanh 2026-01-01 (giữ khoảng cách giữa các tin).
 */
const KEEP_KEYS = new Set(["mimetype", "kind", "source", "upsertType", "action", "admin", "syncType"]);
/** Khóa có giá trị là MÃ TIN (đổi nhất quán, không phải chữ) */
/**
 * Tên enum protobuf (INITIAL_BOOTSTRAP, E2E_ENCRYPTED…) ở trường `type` / `…Type`: nhãn của WhatsApp, không phải dữ liệu
 * người dùng - giữ nguyên. Chỉ ở các trường này: chữ IN HOA trong nội dung tin (conversation, caption…) vẫn bị thay.
 */
export const isEnumField = (key: string | null, s: string): boolean =>
  key !== null && (key === "type" || /[a-z]Type$/.test(key)) && /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/.test(s);
/** Mốc thời gian dạng chuỗi số ở trường …Timestamp / timestamp */
const isTimestampString = (key: string | null, s: string): boolean => key !== null && /timestamp$/i.test(key) && /^\d{9,13}$/.test(s);
const ID_KEYS = new Set(["id", "stanzaId", "messageId", "callId", "msgId"]);
const JID_RE = /^(\d+)(:\d+)?@(s\.whatsapp\.net|c\.us|lid|g\.us|broadcast|newsletter)$/;
const SUFFIX_BASE: Record<string, string> = { "s.whatsapp.net": "849000", "c.us": "849000", lid: "1000000", "g.us": "1203630000", broadcast: "1", newsletter: "1200000" };
const FAKE_EPOCH_S = Date.parse("2026-01-01T00:00:00Z") / 1000;
const isSeconds = (n: number) => Number.isInteger(n) && n > 1_000_000_000 && n < 2_000_000_000;
const isMillis = (n: number) => Number.isInteger(n) && n > 1_000_000_000_000 && n < 2_000_000_000_000;
const isLetter = (ch: string) => /\p{L}/u.test(ch);
const isDigit = (ch: string) => /\p{Nd}/u.test(ch);

export class WaAnonymizer {
  private readonly users = new Map<string, string>();
  private readonly ids = new Map<string, string>();
  private shiftS: number | null = null;

  /**
   * Lượt đọc trước cả loạt: đăng ký mọi JID (để "@<số>" trong chữ đổi đúng dù JID nằm SAU chữ trong tin) và lấy mốc
   * thời gian sớm nhất làm độ dời. Gọi với cả loạt sự kiện trước khi `anonymize` từng cái.
   */
  prime(values: unknown[]): void {
    let min = Infinity;
    const seeTime = (n: number) => {
      const s = isSeconds(n) ? n : isMillis(n) ? Math.floor(n / 1000) : null;
      if (s !== null && s < min) min = s;
    };
    const walk = (v: unknown, key: string | null) => {
      if (typeof v === "number") seeTime(v);
      else if (typeof v === "string") {
        if (isTimestampString(key, v)) seeTime(Number(v));
        const jid = JID_RE.exec(v);
        if (jid) this.user(jid[1]!, jid[3]!);
      } else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k);
    };
    values.forEach((v) => walk(v, null));
    if (this.shiftS === null) this.shiftS = Number.isFinite(min) ? FAKE_EPOCH_S - min : 0;
  }

  anonymize<T>(value: T): T {
    if (this.shiftS === null) this.prime([value]);
    return this.walk(value, null) as T;
  }

  private walk(v: unknown, key: string | null): unknown {
    if (v === null || v === undefined || typeof v === "boolean") return v;
    if (typeof v === "number") return this.number(v);
    if (typeof v === "string") return this.string(v, key);
    if (Array.isArray(v)) return v.map((x) => this.walk(x, key));
    if (typeof v === "object") {
      const o = v as Record<string, unknown>;
      // Bytes của BufferJSON: { type: "Buffer", data: "<base64>" }
      if (o.type === "Buffer" && typeof o.data === "string") return { type: "Buffer", data: "AAAA" };
      // Long của protobufjs
      if (typeof o.low === "number" && typeof o.high === "number" && Object.keys(o).length <= 3) {
        const n = o.high * 2 ** 32 + (o.low >>> 0);
        return this.number(n);
      }
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(o)) out[k] = this.walk(x, k);
      return out;
    }
    return null;
  }

  private number(n: number): number {
    const shift = this.shiftS ?? 0;
    if (isSeconds(n)) return n + shift;
    if (isMillis(n)) return n + shift * 1000;
    return n;
  }

  private string(s: string, key: string | null): string {
    if ((key !== null && KEEP_KEYS.has(key)) || isEnumField(key, s)) return s;
    // Mốc thời gian dạng chuỗi (Long của protobuf ghi ra JSON thành "1766…"): dời như số, không xóa thành 0
    if (isTimestampString(key, s)) return String(this.number(Number(s)));
    const jid = JID_RE.exec(s);
    if (jid) return `${this.user(jid[1]!, jid[3]!)}${jid[2] ?? ""}@${jid[3]}`;
    if (key !== null && ID_KEYS.has(key)) return this.id(s);
    if (key === "vcard") return this.vcard(s);
    if (key === "jpegThumbnail" || key === "thumbnail" || key === "pngThumbnail") return "";
    return this.text(s);
  }

  /** Số giả nhất quán theo loại JID */
  private user(real: string, suffix: string): string {
    const k = `${suffix}:${real}`;
    let fake = this.users.get(k);
    if (!fake) {
      const base = SUFFIX_BASE[suffix] ?? "9";
      fake = `${base}${String(this.users.size + 1).padStart(5, "0")}`;
      this.users.set(k, fake);
      // "@<số>" trong chữ (nhắc tên) phải đổi giống JID tương ứng
      if (suffix === "s.whatsapp.net" || suffix === "lid") this.users.set(`text:${real}`, fake);
    }
    return fake;
  }

  private id(real: string): string {
    let fake = this.ids.get(real);
    if (!fake) {
      fake = `FAKE${String(this.ids.size + 1).padStart(12, "0")}`;
      this.ids.set(real, fake);
    }
    return fake;
  }

  /** Giữ dáng chữ (độ dài, khoảng trắng, dấu, định dạng, emoji), xóa nội dung */
  text(s: string): string {
    let out = "";
    const chars = Array.from(s);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i]!;
      if (isDigit(ch)) {
        let j = i;
        while (j < chars.length && isDigit(chars[j]!)) j++;
        const run = chars.slice(i, j).join("");
        const known = chars[i - 1] === "@" ? this.users.get(`text:${run}`) : undefined;
        out += known ?? "0".repeat(run.length);
        i = j - 1;
      } else if (isLetter(ch)) {
        out += ch === ch.toUpperCase() && ch !== ch.toLowerCase() ? "X" : "x";
      } else {
        out += ch;
      }
    }
    return out;
  }

  private vcard(s: string): string {
    return s
      .split(/(\r?\n)/)
      .map((line) => {
        const colon = line.indexOf(":");
        if (colon === -1) return line;
        const name = line.slice(0, colon).replace(/waid=(\d+)/i, (_m, d: string) => `waid=${this.users.get(`text:${d}`) ?? "0".repeat(d.length)}`);
        const value = line.slice(colon + 1);
        return /^(BEGIN|END|VERSION)$/i.test(name) ? line : `${name}:${this.text(value)}`;
      })
      .join("");
  }
}

/**
 * Soát lần cuối trước khi ghi fixture: chuỗi nào (từ 4 ký tự, có chữ cái hoặc từ 6 chữ số) của bản gốc còn nằm nguyên
 * trong bản ẩn danh thì trả ra - người ghi fixture phải dừng lại. Bỏ qua giá trị của KEEP_KEYS (mimetype...).
 */
/** Từ cấu trúc (BufferJSON, tên trường vCard, mã giả) - có mặt ở bản ẩn danh là bình thường */
const STRUCTURAL_TOKEN = /^(Buffer|https?|www|com|net|whatsapp|VCARD|BEGIN|END|VERSION|FN|ORG|TEL|type|CELL|HOME|WORK|VOICE|MAIN|pref|waid|FAKE\d+)$/i;

export function findLeaks(original: unknown, anonymized: unknown): string[] {
  const out = JSON.stringify(anonymized);
  const leaks = new Set<string>();
  const walk = (v: unknown, key: string | null) => {
    if (typeof v === "string") {
      if ((key !== null && KEEP_KEYS.has(key)) || isEnumField(key, v)) return;
      for (const token of v.split(/[\s,.;:!?()[\]{}"'<>/\\|@=+&#*_~`-]+/)) {
        const sensitive = (token.length >= 4 && /\p{L}/u.test(token) && !/^x+$/i.test(token)) || /^\d{6,}$/.test(token);
        if (sensitive && !STRUCTURAL_TOKEN.test(token) && out.includes(token)) leaks.add(token);
      }
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  walk(original, null);
  return [...leaks];
}
