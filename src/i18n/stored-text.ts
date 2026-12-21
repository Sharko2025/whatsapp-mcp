import { LANGS, type Lang } from "../shared/i18n/lang.js";
import type { Catalog, Dict } from "../shared/i18n/translator.js";
import type { en as archiveEn } from "./archive-display.en.js";
import { archiveDisplayCatalog, archiveDisplayT, outboxCatalog, outboxT, sessionCatalog, sessionT } from "./server-text.js";

/**
 * Câu do chính code của kho viết vào DB (lỗi hàng đợi, lỗi thu hồi / thả cảm xúc, lý do khóa khẩn cấp, sự kiện kết nối,
 * đợt lịch sử) hay giữ trong bộ nhớ daemon (lỗi phiên): không lưu khóa, nên lúc ĐỌC đối chiếu với mẫu câu của hai
 * namespace outbox + session (cả bản Việt lẫn Anh) rồi dựng lại bằng ngôn ngữ người đọc. Không cần migration; dòng cũ
 * vẫn dịch được miễn là mẫu tiếng Việt giữ nguyên chữ. Câu không khớp mẫu nào (lỗi thô của WhatsApp / Baileys / hệ điều
 * hành, lý do người dùng tự gõ) giữ nguyên. Giá trị biến cũng được dịch tiếp (vd "Lỗi khi gửi #5: <câu đã biết>").
 */
type Pattern = { key: string; re: RegExp; vars: string[]; literal: number; render: (lang: Lang, vars: Record<string, string>) => string };

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const MAX_DEPTH = 3;

function compile(key: string, template: string, render: Pattern["render"]): Pattern {
  const vars: string[] = [];
  let src = "^";
  let last = 0;
  let literal = 0;
  for (const m of template.matchAll(/\{(\w+)\}/g)) {
    const text = template.slice(last, m.index);
    literal += text.length;
    src += `${escapeRe(text)}([\\s\\S]*?)`;
    vars.push(m[1]!);
    last = m.index + m[0].length;
  }
  literal += template.length - last;
  return { key, re: new RegExp(`${src}${escapeRe(template.slice(last))}$`), vars, literal, render };
}

type Source = { catalog: Catalog<Dict>; t: (lang: Lang) => { td: (key: string, vars?: Record<string, string>) => string }; keys?: (key: string) => boolean };

function buildPatterns(sources: Source[]): Pattern[] {
  const out: Pattern[] = [];
  for (const { catalog, t, keys } of sources) {
    for (const key of Object.keys(catalog.en).filter((k) => !keys || keys(k))) {
      const render: Pattern["render"] = (lang, vars) => t(lang).td(key, vars);
      for (const lang of LANGS) out.push(compile(key, catalog[lang][key]!, render));
    }
  }
  // Mẫu nhiều chữ cố định thử trước: câu cụ thể thắng câu chung chung
  return out.sort((a, b) => b.literal - a.literal);
}

const lazy = (sources: () => Source[]) => {
  let patterns: Pattern[] | null = null;
  return () => (patterns ??= buildPatterns(sources()));
};
const as = <E extends Dict>(catalog: Catalog<E>, t: (lang: Lang) => { td: (key: keyof E & string, vars?: Record<string, string>) => string }, keys?: (key: string) => boolean): Source => ({
  catalog: catalog as unknown as Catalog<Dict>,
  t: t as Source["t"],
  keys,
});

const storedPatterns = lazy(() => [as(outboxCatalog, outboxT), as(sessionCatalog, sessionT)]);
/**
 * Câu thông báo nhóm (namespace archiveDisplay, các khóa notice*) - chỉ dùng cho tin group_event. Chữ tự sinh khác của
 * tin (cuộc gọi, vị trí, xem một lần...): generated-message-text.ts
 */
const noticePatterns = lazy(() => [as(archiveDisplayCatalog, archiveDisplayT, (k) => k.startsWith("notice"))]);

function localize(text: string, lang: Lang, depth: number): string {
  if (depth > MAX_DEPTH || !text) return text;
  for (const p of storedPatterns()) {
    const m = p.re.exec(text);
    if (!m) continue;
    const vars = Object.fromEntries(p.vars.map((name, i) => [name, localize(m[i + 1]!, lang, depth + 1)]));
    return p.render(lang, vars);
  }
  return text;
}

/**
 * Chữ đã lưu của một tin thông báo nhóm (group_event) KHÔNG có `extras.notice` để dựng lại (dòng cũ / dữ liệu nhập):
 * đổi phần câu sang ngôn ngữ người đọc, giữ nguyên tên ("Lan đã thêm Minh" → "Lan added Minh"). Danh sách tên nối bằng
 * "và" của bản tiếng Việt cũng đổi. Câu không khớp mẫu giữ nguyên.
 */
export function localizeGroupNoticeText(text: string, lang: Lang): string {
  for (const p of noticePatterns()) {
    const m = p.re.exec(text);
    if (!m) continue;
    const and = archiveDisplayT(lang).t("listAnd");
    // Người không rõ: câu dự phòng lưu "Ai đó"
    const someone = (v: string) => (LANGS.some((l) => archiveDisplayT(l).t("someone") === v) ? archiveDisplayT(lang).t("someone") : v);
    const vars = Object.fromEntries(p.vars.map((name, i) => [name, someone(m[i + 1]!.replace(/ (và|and) (?=[^,]*$)/, and))]));
    // Bản tiếng Việt một người / nhiều người cùng câu: nhiều tên thì dùng câu số nhiều
    const many = p.key.endsWith("One") && /, | (và|and) /.test(vars.targets ?? "");
    return many ? archiveDisplayT(lang).td(p.key.replace(/One$/, "Many") as keyof typeof archiveEn, vars) : p.render(lang, vars);
  }
  return text;
}

/** Câu đã lưu → ngôn ngữ người đọc; null giữ null */
export function localizeStoredText<T extends string | null | undefined>(text: T, lang: Lang): T {
  return (typeof text === "string" ? localize(text, lang, 0) : text) as T;
}
