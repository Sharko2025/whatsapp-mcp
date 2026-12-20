import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { stylesToWhatsAppMarkup } from "./outbox-whatsapp-content.js";

describe("định dạng của dashboard -> cú pháp WhatsApp", () => {
  it("đậm / nghiêng / gạch lồng nhau; khoảng trắng đầu cuối nằm ngoài dấu; màu, cỡ, gạch chân (tin xếp hàng từ bản trước) bị bỏ", () => {
    assert.equal(stylesToWhatsAppMarkup("Chào bạn nhé", [{ start: 0, len: 5, st: "b" }, { start: 5, len: 7, st: "i,s" }]), "*Chào* _~bạn nhé~_");
    assert.equal(stylesToWhatsAppMarkup("đỏ to gạch", [{ start: 0, len: 10, st: "c_db342e,f_18,u" }]), "đỏ to gạch");
  });

  it("gạch đầu dòng, đánh số (đếm lại mỗi danh sách), thụt lề hai dấu cách mỗi bậc", () => {
    const text = "Việc:\nmua\nbán\nBước:\nmột\ncon\nhai";
    const at = (line: number) => text.split("\n").slice(0, line).join("\n").length + (line ? 1 : 0);
    const len = (line: number) => text.split("\n")[line]!.length;
    const styles = [
      { start: at(1), len: len(1), st: "lst_1" },
      { start: at(2), len: len(2), st: "lst_1" },
      { start: at(4), len: len(4), st: "lst_2" },
      { start: at(5), len: len(5), st: "lst_2,ind_10" },
      { start: at(6), len: len(6), st: "lst_2" },
      { start: at(0), len: 4, st: "b" },
    ];
    assert.equal(stylesToWhatsAppMarkup(text, styles), "*Việc*:\n- mua\n- bán\nBước:\n1. một\n  1. con\n2. hai");
  });
});
