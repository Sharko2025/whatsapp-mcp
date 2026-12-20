// Phần chung của các test trên số thật (L5 vòng lặp, L6 canary): đọc số đã liên kết trong một thư mục data.
import fs from "node:fs";
import path from "node:path";
import { activeAccount } from "../../src/accounts/account-registry.js";
import { loadOrImportAccountRegistry } from "../../src/accounts/load-or-import-account-registry.js";
import { accountPaths } from "../../src/config/account-paths.js";
import { loadOrCreateAppSecrets } from "../../src/config/app-secrets-store.js";

export const ROOT = path.resolve(new URL("../..", import.meta.url).pathname);
export const tsxBin = path.join(ROOT, "node_modules", ".bin", "tsx");
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Số đang dùng trong `dir`, đường dẫn kho / khóa, khóa giải mã. Chưa liên kết thì báo cách liên kết */
export function linkedAccount(dir: string) {
  const account = activeAccount(loadOrImportAccountRegistry(dir));
  if (!account) throw new Error(`${dir}: chưa liên kết số nào (DATA_DIR=${path.relative(ROOT, dir)} pnpm wa:login)`);
  const paths = accountPaths(dir, account.id);
  if (!fs.existsSync(paths.credentialsFile)) throw new Error(`${dir}: số ${account.id} không còn khóa - liên kết lại`);
  return { account, paths, keyHex: loadOrCreateAppSecrets(dir).secrets.credentialsKeyHex };
}
