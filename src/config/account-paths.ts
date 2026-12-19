import path from "node:path";
import { ACCOUNT_ID_PATTERN } from "../accounts/account-registry.js";
import type { AppEnv } from "./env-schema.js";
import { PROJECT_ROOT } from "./env.js";

/**
 * Mọi file của MỘT nick nằm chung một thư mục `data/accounts/<id>/`: đổi nick
 * (số phụ, số chính...) không trộn dữ liệu, quay lại nick cũ thì nối tiếp.
 */
export type AccountPaths = {
  root: string;
  /** Khóa đăng nhập WhatsApp (khóa Signal, mã hóa từng giá trị) - xem whatsapp/encrypted-auth-store.ts */
  credentialsFile: string;
  databaseFile: string;
  mediaDir: string;
  journalDir: string;
  logFile: string;
  /** Bản chép file của tin hẹn giờ gửi qua MCP (send_file có send_date / send_time), xem stage-scheduled-outbox-files.ts */
  outboxFilesDir: string;
};

export function resolveDataDir(env: AppEnv): string {
  return path.isAbsolute(env.DATA_DIR) ? env.DATA_DIR : path.resolve(PROJECT_ROOT, env.DATA_DIR);
}

export function accountPaths(dataDir: string, accountId: string): AccountPaths {
  if (!ACCOUNT_ID_PATTERN.test(accountId)) throw new Error(`Mã số WhatsApp không hợp lệ: ${accountId}`);
  const root = path.join(dataDir, "accounts", accountId);
  return {
    root,
    credentialsFile: path.join(root, "whatsapp-auth.db"),
    databaseFile: path.join(root, "archive.db"),
    mediaDir: path.join(root, "media"),
    journalDir: path.join(root, "raw-events"),
    logFile: path.join(root, "logs", "daemon.log"),
    outboxFilesDir: path.join(root, "outbox-files"),
  };
}
