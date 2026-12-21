import type { en } from "./auth.en";

/** Namespace "auth": bản tiếng Việt (giữ đúng chữ cũ của dashboard) */
export const vi = {
  tagline: "Kho lưu trữ tin nhắn tài khoản WhatsApp cá nhân",
  passwordLabel: "Mật khẩu dashboard",
  signingIn: "Đang đăng nhập...",
  signIn: "Đăng nhập",

  firstTimeIntro: "Lần đầu sử dụng: tạo mật khẩu để mở kho tin nhắn. Mật khẩu chỉ lưu trên máy này, ở dạng đã mã hóa.",
  newPassword: "Mật khẩu mới",
  minLength: "Ít nhất {min} ký tự",
  minLengthNow: "Ít nhất {min} ký tự (đang có {length})",
  confirmPassword: "Nhập lại mật khẩu",
  mismatch: "✕ Hai lần nhập chưa khớp",
  creating: "Đang tạo...",
  createPassword: "Tạo mật khẩu",
  forgotPassword: "Quên mật khẩu thì chạy lệnh {command} trên máy này để tạo lại.",
} satisfies Record<keyof typeof en, string>;
