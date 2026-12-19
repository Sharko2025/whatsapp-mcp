import qrcode from "qrcode-generator";

/** Ma trận mã QR: true = ô đen */
export function qrMatrix(data: string): boolean[][] {
  const qr = qrcode(0, "L");
  qr.addData(data);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

const FG = { dark: 30, light: 97 } as const;
const BG = { dark: 40, light: 107 } as const;

/**
 * Mã QR cho terminal, ĐEN trên nền TRẮNG bất kể giao diện terminal sáng hay tối (createASCII của thư viện in ký tự khối
 * theo màu chữ, terminal nền tối thì thành mã đảo màu - camera WhatsApp không đọc được). Mỗi ký tự "▀" là hai ô dọc:
 * màu chữ = ô trên, màu nền = ô dưới, nên ô vuông và mã gọn một nửa chiều cao. Viền trắng `margin` ô như chuẩn QR.
 */
export function terminalQr(matrix: boolean[][], margin = 4): string {
  const size = matrix.length + margin * 2;
  const dark = (r: number, c: number) => {
    const rr = r - margin;
    const cc = c - margin;
    return rr >= 0 && cc >= 0 && rr < matrix.length && cc < matrix.length && matrix[rr]![cc]!;
  };
  const lines: string[] = [];
  for (let r = 0; r < size; r += 2) {
    let line = "";
    for (let c = 0; c < size; c++) {
      const top = dark(r, c) ? "dark" : "light";
      const bottom = r + 1 < size && dark(r + 1, c) ? "dark" : "light";
      line += `\x1b[${FG[top]};${BG[bottom]}m▀`;
    }
    lines.push(`${line}\x1b[0m`);
  }
  return lines.join("\n");
}

/** Trang HTML hiện mã QR (dự phòng khi terminal vẫn không quét được); tự tải lại để theo mã mới */
export function qrHtmlPage(data: string): string {
  const qr = qrcode(0, "L");
  qr.addData(data);
  qr.make();
  return [
    "<!DOCTYPE html>",
    '<html lang="vi"><head><meta charset="utf-8"><meta http-equiv="refresh" content="3"><title>Liên kết WhatsApp</title></head>',
    '<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#fff;font:16px system-ui;color:#111">',
    `<div style="text-align:center">${qr.createSvgTag({ cellSize: 8, margin: 4 })}`,
    "<p>WhatsApp trên điện thoại: Cài đặt &gt; Thiết bị liên kết &gt; Liên kết thiết bị, rồi quét mã này.<br>",
    "Trang tự cập nhật khi mã đổi (khoảng 20 giây một lần).</p></div></body></html>",
  ].join("\n");
}
