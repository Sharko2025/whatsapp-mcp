import type { ReactNode } from "react";

/**
 * Logo Pebsteel: file SVG gốc của bộ nhận diện (web/public/brand, chép nguyên byte), KHÔNG vẽ lại, đổi màu, cắt hay kéo méo.
 * viewBox đã gồm khoảng trống bắt buộc quanh logo nên chỉ đặt chiều cao, chiều rộng tự theo tỉ lệ.
 */
export const LOGO_FULL_COLOR = "/gw/brand/pebsteel-logo-fullcolor.svg";
export const LOGO_WHITE = "/gw/brand/pebsteel-logo-white.svg";

/** Khối dùng chung của các trang gateway (thẻ giữa màn hình, tiêu đề / chữ song ngữ Việt - Anh) */
export function Center({ children }: { children: ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center p-6">{children}</div>;
}
export function Card({ children }: { children: ReactNode }) {
  return <div className="card flex w-full max-w-[380px] flex-col gap-3.5 p-7 text-center">{children}</div>;
}

/**
 * Trang vào cửa (đăng nhập, không có quyền, chưa có tài khoản, tạm dừng) theo trang đăng nhập helpdesk.pebsteel.com:
 * nửa trái nền Pebsteel Blue chữ trắng + logo trắng, nửa phải nền trắng chứa nội dung. Màn hẹp (dưới 768px) thì hai nửa xếp chồng.
 */
export function BrandSplit({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white md:flex-row">
      <aside className="flex flex-col justify-between gap-10 bg-[#0031A7] p-10 text-white md:w-1/2">
        <div>
          <p className="m-0 text-[12px] font-bold uppercase tracking-[.18em]">Industrial Excellence</p>
          <h2 className="m-0 mt-5 max-w-[560px] text-[40px] font-bold leading-[1.05] sm:text-[56px]" lang="en">
            Engineered for strength
          </h2>
          <p className="m-0 mt-5 max-w-[520px] text-[16px] leading-relaxed" lang="en">
            Become the benchmark in the steel building industry, through safe, sustainable and innovative solutions.
          </p>
        </div>
        <div>
          <dl className="m-0 flex flex-wrap gap-x-14 gap-y-6" lang="en">
            <div className="flex flex-col-reverse">
              <dt className="mt-1 text-[11px] font-bold uppercase tracking-[.12em]">Projects delivered</dt>
              <dd className="m-0 text-[40px] font-bold leading-none">6000+</dd>
            </div>
            <div className="flex flex-col-reverse">
              <dt className="mt-1 text-[11px] font-bold uppercase tracking-[.12em]">Countries reached</dt>
              <dd className="m-0 text-[40px] font-bold leading-none">50+</dd>
            </div>
          </dl>
          {/* Logo cao 170px; lề âm 34px bù khoảng trống có sẵn trong viewBox để mép chữ thẳng hàng với lề 40px */}
          <div className="mt-10">
            <img src={LOGO_WHITE} alt="Pebsteel" className="block" style={{ height: 170, width: "auto", margin: "-34px 0 -34px -34px" }} />
          </div>
        </div>
      </aside>
      <main className="flex flex-1 flex-col items-center px-6 pb-8 pt-12">
        <div className="my-auto flex w-full max-w-[400px] flex-col gap-5">{children}</div>
        <p className="m-0 mt-12 text-[11px] font-bold uppercase tracking-[.12em] text-ink-soft">© 2026 PEB STEEL BUILDINGS CO.,LTD</p>
      </main>
    </div>
  );
}

/** Tiêu đề lớn màu Pebsteel Blue ở nửa phải của BrandSplit */
export function BrandTitle({ children }: { children: ReactNode }) {
  return <h1 className="m-0 text-[32px] font-bold leading-tight text-brand-500">{children}</h1>;
}

/** Ô ghi chú nền xanh 10% (chữ đen) */
export function NoteBox({ children }: { children: ReactNode }) {
  return <div className="rounded-xl bg-brand-50 px-4 py-3 text-left text-[13px] leading-relaxed text-ink">{children}</div>;
}

/** Dấu "G" nhiều màu của Google: bắt buộc theo quy định thương hiệu của Google cho nút đăng nhập, nằm trong vòng tròn trắng */
export function GoogleMark() {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 48 48">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
    </span>
  );
}

/** Song ngữ: tiếng Việt trước, tiếng Anh nhỏ hơn ngay dưới */
export function Title({ vi, en }: { vi: ReactNode; en: ReactNode }) {
  return (
    <div>
      <h1 className="m-0 text-[18px] font-bold">{vi}</h1>
      <p className="m-0 mt-0.5 text-[14px] text-ink-soft" lang="en">
        {en}
      </p>
    </div>
  );
}
export function Soft({ vi, en }: { vi: ReactNode; en: ReactNode }) {
  return (
    <div>
      <p className="m-0 text-[13.5px] leading-relaxed text-ink">{vi}</p>
      <p className="m-0 mt-1 text-[12.5px] leading-relaxed text-ink-soft" lang="en">
        {en}
      </p>
    </div>
  );
}
export function BtnLabel({ vi, en }: { vi: string; en: string }) {
  return (
    <span className="flex flex-col items-center leading-tight">
      <span>{vi}</span>
      <span className="text-[11.5px] font-normal" lang="en">
        {en}
      </span>
    </span>
  );
}
/** Logo màu đầy đủ trong thẻ giữa màn hình (trang OAuth) */
export function Logo() {
  return <img src={LOGO_FULL_COLOR} alt="Pebsteel" className="self-center" style={{ height: 100, width: "auto" }} />;
}
/** Thông báo lỗi: chữ đen trên nền xanh 20% kèm dấu ✕ (bộ màu không có đỏ, không báo lỗi chỉ bằng màu) */
export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p className="m-0 rounded-lg bg-brand-100 px-3 py-2 text-left text-[13px] text-ink" role="alert">
      <span aria-hidden="true">✕ </span>
      {children}
    </p>
  );
}
export function SignOut() {
  return (
    <a className="text-[12.5px] text-brand-500 hover:underline" href="/auth/logout">
      Đăng xuất Google · <span lang="en">Sign out of Google</span>
    </a>
  );
}
