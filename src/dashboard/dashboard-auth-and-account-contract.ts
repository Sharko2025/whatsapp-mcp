/**
 * Phần HỢP ĐỒNG API về đăng nhập dashboard, phiên WhatsApp và danh sách số (xem quy
 * ước chung ở dashboard-api-contract.ts). Chỉ có kiểu.
 */

// ---------- Mật khẩu dashboard ----------
// GET  /api/auth/status                     -> AuthStatusResponse (không cần phiên)
// POST /api/auth/setup   body SetupRequest  -> 200 MeResponse (đặt cookie) | 400 sai dữ liệu | 409 đã có mật khẩu
// POST /api/auth/login   body LoginRequest  -> 200 MeResponse (đặt cookie) | 401 sai | 409 chưa tạo | 429 sai quá nhiều lần
// POST /api/auth/logout  body {}            -> 200 { ok: true } (xóa cookie)
// GET  /api/auth/me                         -> 200 MeResponse | 401
// DEPLOY_MODE=gateway: không có mật khẩu (gateway đã đăng nhập Google) - status luôn loggedIn, setup / login / logout 404;
// đăng xuất là /auth/logout của gateway.
export type DeployMode = "local" | "gateway";
export type AuthStatusResponse = { passwordSet: boolean; loggedIn: boolean; mode: DeployMode };
export type SetupRequest = { password: string; confirm: string };
export type LoginRequest = { password: string };
export type MeResponse = {
  ok: true;
  timeZone: string;
  version: string;
  mode: DeployMode;
  /** Email Google của chủ container (chế độ gateway); null khi chạy trên máy cá nhân */
  userEmail: string | null;
};

// ---------- Kết nối AI (MCP qua HTTPS) ----------
// GET  /api/mcp/info                          -> McpInfoResponse
// GET  /api/mcp/tokens                        -> McpTokensResponse (token đang dùng, không có giá trị token)
// POST /api/mcp/tokens  body McpCreateTokenRequest -> 200 McpCreateTokenResponse (token trả về MỘT lần) | 400
// POST /api/mcp/tokens/:id/revoke  body {}    -> 200 McpRevokeTokenResponse | 404
// GET  /api/mcp/calls                         -> McpCallsResponse (nhật ký gọi gần nhất, không có nội dung)
export type McpTokenItem = {
  id: number;
  name: string;
  prefix: string;
  createdAt: string;
  /** null = không bao giờ hết hạn (chỉ hết khi thu hồi) */
  expiresAt: string | null;
  lastUsedAt: string | null;
  /** Token OAuth (ChatGPT web...): tên miền ứng dụng, vd chatgpt.com; null = token tự tạo */
  client: string | null;
};
export type McpInfoResponse = {
  /** Địa chỉ MCP để dán vào Claude / Gemini (vd https://whatsapp-mcp.dev.pebsteel.com/mcp) */
  url: string;
  /** Nick đang dùng ở chế độ Chỉ đọc (AI chỉ đọc được); null khi chưa có nick */
  readOnly: boolean | null;
  /** Hạn dùng chọn được (ngày); 0 = không bao giờ hết hạn */
  lifetimesDays: number[];
};
export type McpTokensResponse = { tokens: McpTokenItem[] };
/** client: chỉ gateway gửi, lúc tạo token OAuth sau trang đồng ý (tên miền ứng dụng, vd chatgpt.com) */
export type McpCreateTokenRequest = { name: string; days: number; client?: string | null };
export type McpRevokeTokenResponse = { ok: true; name: string; client: string | null };
export type McpCreateTokenResponse = { token: string; item: McpTokenItem };
export type McpCallItem = {
  at: string;
  tokenName: string | null;
  method: string;
  tool: string | null;
  outcome: "ok" | "tool_error" | "unauthorized" | "rate_limited" | "blocked" | "error";
  ip: string | null;
  /** Đi vào /mcp-oauth (① OAuth) hay /mcp (② token); null = dòng cũ */
  via: "oauth" | "token" | null;
};
export type McpCallsResponse = { calls: McpCallItem[] };

// ---------- Số WhatsApp ----------
// GET  /api/accounts                        -> AccountsResponse
// POST /api/accounts/:id/activate  {}       -> SessionStatus | 404 | 429 vừa đăng nhập, đợi chút
// Mỗi lúc chỉ MỘT số chạy. Đổi số: số đang chạy dừng (giữ khóa liên kết), dữ liệu từng số giữ riêng.
export type AccountSummary = {
  id: string;
  uid: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  lastActiveAt: string | null;
  /** Còn khóa liên kết đã lưu: chuyển sang là chạy được ngay, không cần quét QR */
  hasCredentials: boolean;
  active: boolean;
  /** Chỉ đọc: không soạn, không gửi gì qua số này */
  readOnly: boolean;
};
export type AccountsResponse = { accounts: AccountSummary[] };

// ---------- Đồng bộ lịch sử từ điện thoại ----------
// GET  /api/mobile-sync                                  -> MobileSyncResponse
// POST /api/mobile-sync/start  { fromDate?, toDate? }    -> MobileSyncResponse | 400 | 409 nick chưa chạy / đang có lượt
// POST /api/mobile-sync/cancel {}                        -> MobileSyncResponse
// POST /api/mobile-sync/suggestion/dismiss {}            -> MobileSyncResponse (thôi nhắc quãng có thể thiếu tin)
// fromDate / toDate: "YYYY-MM-DD" theo giờ của kho; bỏ trống = không giới hạn phía đó.
export type MobileSyncStage =
  | "idle" | "requesting" | "waiting_confirm" | "waiting_backup" | "mobile_idle" | "downloading"
  | "decrypting" | "resolving_ids" | "importing" | "completed" | "failed" | "cancelled";
export type MobileSyncStatus = {
  stage: MobileSyncStage;
  /** 0-100 cho bước đang chạy (tải / giải mã / nhập) */
  progress: number;
  message: string;
  range?: { fromTs: number | null; toTs: number | null };
  error?: string;
  stats?: { conversations: number; conversationsResolved: number; conversationsUnresolved: number; messagesRead: number; messagesImported: number; messagesSkipped: number; messagesOutOfRange: number; durationMs: number };
  startedAt?: number;
  updatedAt: number;
};
/**
 * Quãng có thể thiếu tin sau một lúc không nghe: gợi ý đồng bộ từ điện thoại quãng này để lấy lại. `fromDate` / `toDate`
 * theo giờ kho, điền sẵn vào ô ngày. Phần /api/mobile-sync là của zalo-mcp: wa-mcp chưa có route nào.
 */
export type PhoneSyncSuggestionInfo = { fromIso: string; toIso: string; fromDate: string; toDate: string };
export type MobileSyncResponse = { available: boolean; status: MobileSyncStatus | null; suggestion: PhoneSyncSuggestionInfo | null };
export type MobileSyncStartRequest = { fromDate?: string; toDate?: string };

// ---------- Phiên WhatsApp của số đang dùng ----------
// GET  /api/session                 -> SessionStatus (web hỏi lại mỗi 2 giây khi đang ở màn liên kết)
// POST /api/session/link  { phone? } -> SessionStatus  (dừng số đang chạy, tạo mã QR - hoặc mã ghép 8 ký tự khi có
//                                       `phone`; liên kết số nào thì dùng số đó)
// POST /api/session/start      {}   -> SessionStatus  (mở lại bằng khóa đã lưu + chạy listener) | 429
// POST /api/session/stop       {}   -> SessionStatus  (dừng listener, giữ khóa; cũng là nút Hủy liên kết đang chờ)
// POST /api/session/logout     {}   -> SessionStatus  (hủy liên kết thiết bị trên WhatsApp + XÓA khóa đã lưu)
// Lỗi 429 = vừa mở phiên xong, chặn mở dồn dập
export type SessionState =
  | "logged_out" // chưa liên kết (hoặc WhatsApp đã hủy liên kết)
  | "qr_pending" // đang chờ quét QR / nhập mã ghép trên điện thoại
  | "logging_in" // đang mở phiên bằng khóa đã lưu
  | "running" // đã mở, listener chạy (xem listenerConnected)
  | "stopped" // có khóa nhưng người dùng đã dừng
  | "gave_up" // WhatsApp đóng kết nối không cho nối lại (thiết bị khác thay chỗ, bị cấm)
  | "error"; // lỗi, xem lastError

/** waiting_scan: chờ quét QR; waiting_code: chờ nhập mã ghép trên điện thoại */
export type QrStatus = "waiting_scan" | "waiting_code" | "expired" | "declined";

export type SessionStatus = {
  state: SessionState;
  /** Nick đang dùng; null khi chưa đăng nhập nick nào */
  account: AccountSummary | null;
  selfUid: string | null;
  displayName: string | null;
  listenerConnected: boolean;
  /** Listener đang chờ tự nối lại: giờ hẹn (ISO); null khi đang kết nối / không hẹn */
  listenerRetryAt: string | null;
  /** Mã + lý do WhatsApp đóng kết nối lần gần nhất (vd 428 "Connection Closed") */
  listenerCloseCode: number | null;
  listenerCloseReason: string | null;
  /** Ảnh QR (GIF) base64 KHÔNG có tiền tố data:, chỉ có khi state = "qr_pending" và liên kết bằng QR */
  qrImageBase64: string | null;
  /** Mã ghép 8 ký tự để nhập trên điện thoại (WhatsApp > Thiết bị đã liên kết > Liên kết bằng số điện thoại) */
  pairingCode: string | null;
  qrStatus: QrStatus | null;
  lastError: string | null;
  lastHeartbeatAt: string | null;
};
