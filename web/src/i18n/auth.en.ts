/**
 * Namespace "auth" (dashboard, phần A): trang đăng nhập bằng mật khẩu dashboard và form tạo mật khẩu lần đầu.
 * Tiếng Anh là nguồn của khóa; tiếng Việt ở auth.vi.ts. Glossary: xem shared.en.ts.
 */
export const en = {
  tagline: "Archive of a personal WhatsApp account's messages",
  passwordLabel: "Dashboard password",
  signingIn: "Signing in...",
  signIn: "Sign in",

  firstTimeIntro: "First time here: create a password to open the message archive. The password is stored only on this computer, encrypted.",
  newPassword: "New password",
  minLength: "At least {min} characters",
  minLengthNow: "At least {min} characters (currently {length})",
  confirmPassword: "Confirm password",
  mismatch: "✕ The passwords don't match",
  creating: "Creating...",
  createPassword: "Create password",
  forgotPassword: "Forgot the password? Run {command} on this computer to create a new one.",
} as const;
