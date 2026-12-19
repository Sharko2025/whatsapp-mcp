import type { DatabaseSync } from "node:sqlite";
import type { Logger } from "pino";
import type { AccountPaths } from "../config/account-paths.js";
import type { AppEnv } from "../config/env-schema.js";
import type { McpToolContext } from "../mcp/http/mcp-http-route.js";
import type { DashboardAuth } from "./dashboard-auth.js";
import type { AccountSummary, SessionStatus } from "./dashboard-api-contract.js";

/** Phần quản lý số + phiên WhatsApp mà dashboard cần - interface để test thay bằng bản giả */
export type AccountControl = {
  status: () => SessionStatus;
  accounts: () => AccountSummary[];
  /** Nick đang dùng (DB + thư mục); null khi chưa đăng nhập nick nào */
  active: () => { account: { id: string }; paths: AccountPaths; db: DatabaseSync } | null;
  /** Liên kết thiết bị mới: mã QR, hoặc mã ghép 8 ký tự khi có `phone` */
  startLink: (phone?: string) => void;
  startActive: () => Promise<void>;
  stopActive: () => void;
  /** Nối listener lại ngay (đang chờ tự nối lại); false nếu không có gì để nối */
  reconnectActive: () => boolean;
  logoutActive: () => void | Promise<void>;
  switchTo: (id: string) => Promise<void>;
  /** Nick ở chế độ Chỉ đọc; nick lạ coi như chỉ đọc */
  isReadOnly: (id: string) => boolean;
  setReadOnly: (id: string, readOnly: boolean) => void;
};

/** Dùng chung cho cả dashboard: mật khẩu, danh sách nick, cấu hình */
export type DashboardAppContext = {
  env: AppEnv;
  auth: DashboardAuth;
  accounts: AccountControl;
  version: string;
  /** MCP qua HTTP(S): kho token (`data/instance.db`) + ngữ cảnh tool theo nick đang dùng. Không có = không mở /mcp */
  mcp?: { instanceDb: DatabaseSync; toolContext: McpToolContext };
};

/**
 * Ngữ cảnh của route đọc kho / gửi / cài đặt / media: DB + thư mục của NICK ĐANG DÙNG.
 * Đổi nick là dashboard chuyển sang bộ route dựng cho nick kia.
 */
export type DashboardContext = {
  db: DatabaseSync;
  env: AppEnv;
  paths: AccountPaths;
  /** Đọc lại mỗi lần hỏi: bật / tắt Chỉ đọc trên dashboard là ăn ngay */
  readOnly: () => boolean;
  /** Log của dashboard */
  log?: Logger;
};
