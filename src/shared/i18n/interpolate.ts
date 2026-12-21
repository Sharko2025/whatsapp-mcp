/**
 * Chèn biến vào chuỗi dịch: `interpolate("Hello {name}", { name: "An" })` → "Hello An".
 * Chỗ giữ chỗ là `{tên}` (chữ, số, gạch dưới). Thiếu biến thì giữ nguyên `{tên}` để dễ thấy lỗi.
 */
const PLACEHOLDER = /\{(\w+)\}/g;

/** Tên các chỗ giữ chỗ trong một chuỗi (ở mức kiểu): "Hi {a}, {b}" → "a" | "b" */
export type Placeholders<S extends string> = S extends `${string}{${infer P}}${infer Rest}` ? P | Placeholders<Rest> : never;

export type Vars<V = string | number> = Record<string, V>;

export function interpolate(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(PLACEHOLDER, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
}

/**
 * Như interpolate nhưng giữ nguyên giá trị biến (không ép thành chuỗi): trả mảng đoạn chữ + giá trị, để giao diện
 * chèn được phần tử (vd email in đậm) vào giữa câu.
 */
export function interpolateParts<V>(template: string, vars: Record<string, V>): Array<string | V> {
  const out: Array<string | V> = [];
  let last = 0;
  for (const m of template.matchAll(PLACEHOLDER)) {
    const name = m[1]!;
    if (!(name in vars)) continue;
    if (m.index > last) out.push(template.slice(last, m.index));
    out.push(vars[name]!);
    last = m.index + m[0].length;
  }
  if (last < template.length) out.push(template.slice(last));
  return out;
}
