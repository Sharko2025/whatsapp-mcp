/**
 * Hướng dẫn cú pháp định dạng chữ cho các lệnh gửi của MCP (send_message, schedule_message, draft_message, chữ của send_file).
 * Kho đổi markdown thông dụng sang cú pháp WhatsApp: src/archive/whatsapp-text-format.ts (`markdownToWhatsApp`).
 */
export const FORMAT_HELP =
  "Định dạng (tùy chọn, cú pháp WhatsApp): *đậm* (hoặc **đậm**), _nghiêng_, ~gạch ngang~ (hoặc ~~gạch~~), `mã`, ```khối mã```; dòng bắt " +
  "đầu '- ' là gạch đầu dòng, '1. ' là đánh số, '> ' là trích dẫn. WhatsApp KHÔNG có màu, cỡ chữ, gạch chân. Không dùng dấu nào " +
  "thì gửi chữ thường.";
