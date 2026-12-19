import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { qrHtmlPage, qrMatrix, terminalQr } from "./terminal-qr.js";

/** Đọc ngược chuỗi terminal thành ma trận ô (true = đen), kể cả viền */
function decodeTerminal(text: string): boolean[][] {
  const rows: boolean[][] = [];
  for (const line of text.split("\n")) {
    const top: boolean[] = [];
    const bottom: boolean[] = [];
    for (const m of line.matchAll(/\x1b\[(\d+);(\d+)m▀/g)) {
      top.push(m[1] === "30");
      bottom.push(m[2] === "40");
    }
    rows.push(top, bottom);
  }
  return rows;
}

describe("mã QR trong terminal", () => {
  const data = "2@abcDEF123,xyz789,AAAA,BBBB";
  const matrix = qrMatrix(data);

  it("đọc ngược ra đúng từng ô, đen trên nền trắng, có viền 4 ô", () => {
    const grid = decodeTerminal(terminalQr(matrix));
    const size = matrix.length + 8;
    assert.equal(grid[0]!.length, size);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const inside = r >= 4 && c >= 4 && r < size - 4 && c < size - 4;
        // dòng lẻ cuối cùng (nếu có) là nửa dưới thừa, luôn trắng
        const want = inside ? matrix[r - 4]![c - 4]! : false;
        assert.equal(grid[r]![c], want, `ô ${r},${c}`);
      }
    }
    // ô góc trên trái của mẫu định vị luôn đen
    assert.equal(grid[4]![4], true);
  });

  it("mọi dòng kết thúc bằng mã xóa màu", () => {
    for (const line of terminalQr(matrix).split("\n")) assert.ok(line.endsWith("\x1b[0m"));
  });

  it("trang HTML có mã SVG và tự tải lại", () => {
    const html = qrHtmlPage(data);
    assert.match(html, /<svg/);
    assert.match(html, /http-equiv="refresh"/);
  });
});
