import { IANAZone } from "luxon";
import { z } from "zod";

/**
 * Schema biến môi trường. Module THUẦN: chỉ parse một object nguồn, không đọc
 * `process.env`, không đọc file - để test truyền nguồn giả vào được.
 *
 * Mọi núm chỉnh vận hành (trần gửi, nhịp, khung giờ, thời gian chờ nối lại...)
 * đều nằm ở đây với giá trị mặc định AN TOÀN, để chỉnh sau khi chạy thật mà
 * không phải sửa code.
 */

/** `z.coerce.boolean()` coi chuỗi "false" là true - phải tự parse */
const flag = (defaultValue: boolean) =>
  z
    .enum(["true", "false", "1", "0"])
    .default(defaultValue ? "true" : "false")
    .transform((v) => v === "true" || v === "1");

const int = (defaultValue: number, min: number, max: number) =>
  z.coerce.number().int().min(min).max(max).default(defaultValue);

export const envSchema = z
  .object({
    /** Thư mục dữ liệu, tương đối với gốc project nếu không phải đường dẫn tuyệt đối */
    DATA_DIR: z.string().min(1).default("./data"),
    ARCHIVE_TIMEZONE: z
      .string()
      .default("Asia/Ho_Chi_Minh")
      .refine((tz) => IANAZone.isValidZone(tz), "timezone IANA không hợp lệ"),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
    /**
     * KHÔNG cần đặt: khóa mã hóa khóa đăng nhập WhatsApp tự sinh ở data/app-secrets.json. Chỉ máy chạy bản
     * cũ (khóa nằm trong .env) mới để dòng này, để lần đầu app lấy đúng khóa cũ.
     */
    CREDENTIALS_ENCRYPTION_KEY: z
      .string()
      .regex(/^[0-9a-fA-F]{64}$/, "phải là 64 ký tự hex")
      .optional(),

    // Nối lại WhatsApp khi rớt: giãn dần từ BASE tới MAX
    RECONNECT_BASE_DELAY_SECONDS: int(2, 1, 3600),
    RECONNECT_MAX_DELAY_SECONDS: int(300, 1, 86400),
    /** Hai lần liên kết / mở phiên cách nhau tối thiểu chừng này giây (không dồn dập lên WhatsApp) */
    WHATSAPP_LOGIN_COOLDOWN_SECONDS: int(30, 0, 3600),
    /** Mức log của Baileys (rất ồn ở info) */
    BAILEYS_LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("warn"),
    /** Chạy daemon trên WhatsApp GIẢ trong bộ nhớ (dev / demo / test giao diện) - không bao giờ bật khi chạy thật */
    WHATSAPP_FAKE: flag(false),

    // Hỏi WhatsApp tên + thành viên nhóm, ảnh đại diện: mỗi lượt cách nhau chừng này giây
    DIRECTORY_SYNC_HOURS: int(6, 0, 168),
    DIRECTORY_CONTACT_LOOKUP_GAP_SECONDS: int(20, 0, 3600),
    DIRECTORY_RATE_LIMIT_PAUSE_MINUTES: int(30, 1, 360),

    // Tải media: WhatsApp xóa file khỏi máy chủ sau một thời gian nên tải NGAY
    MEDIA_DOWNLOAD_ENABLED: flag(true),
    MEDIA_MAX_MEGABYTES: int(2048, 1, 4096),
    MEDIA_MAX_ATTEMPTS: int(5, 1, 50),

    // Cổng gửi - MẶC ĐỊNH (dashboard sửa được, phần sửa lưu trong DB và đè lên đây).
    // WhatsApp khóa số rất nặng tay (luật chặt hơn zalo-mcp, CLAUDE.md): tin lẻ CHỈ tới hội thoại đã có / người trong danh bạ điện thoại; gửi LÔ
    // (nhiều người) TẮT mặc định (trần ngày 0) - bật thì để trần thấp, nhịp dài.
    SEND_SINGLE_MIN_GAP_SECONDS: int(5, 0, 3600),
    SEND_BATCH_MIN_GAP_SECONDS: int(120, 1, 7200),
    SEND_BATCH_MAX_GAP_SECONDS: int(300, 1, 7200),
    SEND_BATCH_WINDOW_START_HOUR: int(8, 0, 23),
    SEND_BATCH_WINDOW_END_HOUR: int(21, 1, 24),
    SEND_BATCH_DAILY_CAP: int(0, 0, 500),
    SEND_BATCH_MAX_ITEMS: int(20, 1, 200),
    /** Tin hẹn giờ / đã duyệt trễ quá bấy nhiêu giờ so với giờ dự kiến thì bỏ, không gửi nữa */
    SEND_MAX_LATENESS_HOURS: int(12, 1, 720),
    // Tra số điện thoại có dùng WhatsApp không (lookup_phones, gọi onWhatsApp): DẤU HIỆU BỊ KHÓA NICK ĐÃ BIẾT khi tra
    // nhiều - trần ngày RẤT thấp, nhịp dài. 0 = tắt hẳn.
    PHONE_LOOKUP_DAILY_CAP: int(5, 0, 50),
    PHONE_LOOKUP_MIN_GAP_SECONDS: int(60, 1, 3600),
    PHONE_LOOKUP_MAX_GAP_SECONDS: int(180, 1, 3600),

    // Dashboard web (chạy cùng daemon). Mật khẩu tạo trên dashboard ở lần mở đầu tiên.
    DASHBOARD_HOST: z.string().min(1).default("127.0.0.1"),
    DASHBOARD_PORT: int(3210, 1, 65535),
    // Dashboard tự cập nhật (SSE): khi có tab đang mở, dò kho tìm tin / cảm xúc / file mới mỗi chừng này ms
    DASHBOARD_LIVE_CHECK_MS: int(1000, 200, 60_000),
    /** Host thêm được phép (cách nhau dấu phẩy), vd tên container mà gateway gọi tới: "wamcp-u3:3210" */
    DASHBOARD_ALLOWED_HOSTS: z
      .string()
      .default("")
      .transform((v) => v.split(",").map((h) => h.trim().toLowerCase()).filter(Boolean)),

    // Cách chạy. local (mặc định): trên máy của một người, đăng nhập dashboard bằng mật khẩu (như repo gốc).
    // gateway: một container của một người trên server chung, đứng sau gateway (đăng nhập Google). Không có mật khẩu:
    // chỉ nhận yêu cầu kèm email do gateway ký bằng GATEWAY_SHARED_SECRET, và email đó phải là GATEWAY_OWNER_EMAIL.
    DEPLOY_MODE: z.enum(["local", "gateway"]).default("local"),
    GATEWAY_OWNER_EMAIL: z.string().trim().toLowerCase().email().optional(),
    /** Khóa ký chung với gateway, hex >= 32 byte; mỗi container một khóa riêng */
    GATEWAY_SHARED_SECRET: z
      .string()
      .regex(/^[0-9a-fA-F]{64,}$/, "phải là chuỗi hex >= 64 ký tự (32 byte)")
      .optional(),
    /** Mã người dùng trong token MCP (wmcp_<mã>_...): gateway dựa vào đây chuyển /mcp tới đúng container */
    MCP_INSTANCE_ID: z.string().regex(/^[a-z0-9]{1,16}$/, "chữ thường / số, tối đa 16 ký tự").default("local"),
    /** Địa chỉ ngoài của app (vd https://whatsapp-mcp.dev.pebsteel.com): mục Kết nối AI hiện <PUBLIC_URL>/mcp */
    PUBLIC_URL: z.string().url().optional(),
    /** Trần số lần gọi /mcp mỗi phút của MỘT token */
    MCP_CALLS_PER_MINUTE: int(60, 1, 6000),
  })
  .refine((e) => e.SEND_BATCH_MIN_GAP_SECONDS <= e.SEND_BATCH_MAX_GAP_SECONDS, {
    message: "SEND_BATCH_MIN_GAP_SECONDS phải <= SEND_BATCH_MAX_GAP_SECONDS",
    path: ["SEND_BATCH_MIN_GAP_SECONDS"],
  })
  .refine((e) => e.PHONE_LOOKUP_MIN_GAP_SECONDS <= e.PHONE_LOOKUP_MAX_GAP_SECONDS, {
    message: "PHONE_LOOKUP_MIN_GAP_SECONDS phải <= PHONE_LOOKUP_MAX_GAP_SECONDS",
    path: ["PHONE_LOOKUP_MIN_GAP_SECONDS"],
  })
  .refine((e) => e.SEND_BATCH_WINDOW_START_HOUR < e.SEND_BATCH_WINDOW_END_HOUR, {
    message: "SEND_BATCH_WINDOW_START_HOUR phải nhỏ hơn SEND_BATCH_WINDOW_END_HOUR",
    path: ["SEND_BATCH_WINDOW_START_HOUR"],
  })
  .refine((e) => e.RECONNECT_BASE_DELAY_SECONDS <= e.RECONNECT_MAX_DELAY_SECONDS, {
    message: "RECONNECT_BASE_DELAY_SECONDS phải <= RECONNECT_MAX_DELAY_SECONDS",
    path: ["RECONNECT_BASE_DELAY_SECONDS"],
  })
  .refine((e) => e.DEPLOY_MODE !== "gateway" || (e.GATEWAY_OWNER_EMAIL && e.GATEWAY_SHARED_SECRET), {
    message: "DEPLOY_MODE=gateway cần GATEWAY_OWNER_EMAIL và GATEWAY_SHARED_SECRET",
    path: ["DEPLOY_MODE"],
  });

export type AppEnv = z.infer<typeof envSchema>;

/** Parse nguồn biến môi trường; sai thì ném lỗi liệt kê đủ từng biến hỏng */
export function parseEnv(source: Record<string, string | undefined>): AppEnv {
  // Chuỗi rỗng coi như chưa đặt, để `.default()` có tác dụng với dòng `KEY=` trong .env
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, v]) => v !== undefined && v.trim() !== ""),
  );
  const result = envSchema.safeParse(cleaned);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Cấu hình .env không hợp lệ:\n${lines.join("\n")}`);
  }
  return result.data;
}
