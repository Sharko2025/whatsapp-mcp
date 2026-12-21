/**
 * i18n nhỏ, có kiểu, không thư viện. Lõi không đụng DOM: dùng được ở server (gateway) lẫn trình duyệt.
 * React: `src/shared/i18n/react.tsx` (LangProvider + useT). Cách thêm namespace: xem translator.ts.
 */
export * from "./format.js";
export * from "./interpolate.js";
export * from "./lang.js";
export * from "./translator.js";
