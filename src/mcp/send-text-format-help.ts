/**
 * Hướng dẫn cú pháp định dạng chữ cho các lệnh gửi của MCP (send_message, schedule_message, draft_message, chữ của send_file).
 * Kho đổi markdown thông dụng sang cú pháp WhatsApp: src/archive/whatsapp-text-format.ts (`markdownToWhatsApp`).
 */
export const FORMAT_HELP =
  "Formatting (optional, WhatsApp syntax): *bold* (or **bold**), _italic_, ~strikethrough~ (or ~~strike~~), `code`, ```code block```; " +
  "a line starting with '- ' is a bullet, '1. ' a numbered item, '> ' a quote. WhatsApp has NO colours, font sizes or underline. " +
  "Without any marks the text is sent as plain text.";
