/**
 * Một đoạn định dạng chữ để dashboard vẽ (dùng chung với zalo-mcp). WhatsApp chỉ có đậm, nghiêng, gạch ngang, chữ mã
 * (`whatsapp-text-format.ts`); màu, cỡ chữ, gạch chân, danh sách, thụt lề giữ trong kiểu cho dashboard dùng chung.
 * Vị trí theo đơn vị UTF-16 của chữ (giống String của JavaScript).
 */
export type TextStyleSpan = {
  start: number;
  end: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  /** "#rrggbb" hoặc null */
  color: string | null;
  size: "small" | "big" | "xbig" | null;
  /** Chỗ nhắc tên (@Tên): tô xanh như WhatsApp */
  mention?: boolean;
  /** Chữ mã (WhatsApp: `mã` hoặc ```khối mã```): phông chữ đều */
  mono?: boolean;
  /** Dòng bắt đầu ở `start` là một mục danh sách (gạch đầu dòng / đánh số) */
  list?: "bullet" | "number";
  /** Dòng bắt đầu ở `start` thụt lề mấy bậc (1-5) */
  indent?: number;
};
