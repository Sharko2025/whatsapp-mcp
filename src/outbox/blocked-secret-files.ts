import path from "node:path";
import { outboxT } from "../i18n/server-text.js";
import type { Lang } from "../shared/i18n/lang.js";

/**
 * Chặn cứng file rõ ràng là bí mật khi gửi file qua WhatsApp (người dùng chốt 2026-11-09): kể cả khi người dùng đã duyệt, một tin
 * nhắn "lừa" cũng không khiến Claude gửi được khóa / mật khẩu đi. Chỉ chặn loại chắc chắn bí mật, không chặn theo thư mục.
 */
const SECRET_NAMES = new Set([
  ".npmrc",
  ".netrc",
  ".pypirc",
  ".git-credentials",
  ".pgpass",
  "credentials",
  "credentials.json",
  "credentials.enc",
  "known_hosts",
  "authorized_keys",
]);
/** Khóa riêng, kho chứng chỉ, kho mật khẩu */
const SECRET_EXT = new Set([".pem", ".key", ".p12", ".pfx", ".jks", ".keystore", ".ppk", ".kdbx", ".gpg", ".asc"]);
/** Thư mục cất khóa của các công cụ: mọi file trong đó */
const SECRET_DIRS = new Set([".ssh", ".aws", ".gnupg", ".azure", ".kube", ".docker"]);
/** File mẫu cấu hình (.env.example...) không chứa bí mật thật */
const TEMPLATE_SUFFIX = /\.(example|sample|template|dist)$/i;

/**
 * Lý do chặn (null = gửi được), bằng ngôn ngữ `lang` (MCP truyền tiếng Anh). `filePath` là đường dẫn trên máy. Tách theo cả `\` lẫn `/` bất kể máy chạy Windows hay
 * macOS: chặn giống nhau mọi nơi (trên macOS `path.basename("C:\\x\\.env")` trả cả chuỗi, file .env lọt qua).
 */
export function secretFileReason(filePath: string, lang: Lang): string | null {
  const t = outboxT(lang);
  const parts = filePath.toLowerCase().split(/[\\/]+/);
  const name = parts.at(-1) ?? "";
  const dirs = parts.slice(0, -1);
  if (dirs.some((d) => SECRET_DIRS.has(d))) return t.t("secretKeyDir");
  if ((name === ".env" || name.startsWith(".env.")) && !TEMPLATE_SUFFIX.test(name)) return t.t("secretEnvFile");
  if (SECRET_NAMES.has(name)) return t.t("secretCredentials");
  if (/^id_(rsa|dsa|ecdsa|ed25519)$/.test(name)) return t.t("secretSshKey");
  if (SECRET_EXT.has(path.extname(name))) return t.t("secretKeyFile");
  return null;
}
