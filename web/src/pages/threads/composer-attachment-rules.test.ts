import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isPhotoName, pasteProblem, pickProblem, sendAsForPasted } from "./composer-attachment-rules";

const f = (name: string, size = 100) => ({ name, size });

describe("luật chọn file trong khung soạn tin", () => {
  it("nút Gửi hình ảnh chỉ nhận đuôi ảnh jpg / png / webp / gif", () => {
    assert.equal(isPhotoName("anh-mau.JPG"), true);
    assert.equal(isPhotoName("anh-mau.webp"), true);
    assert.equal(isPhotoName("anh-mau.jxl"), false);
    assert.equal(sendAsForPasted("anh-dan-mau.png"), "photo", "vi");
    assert.equal(sendAsForPasted("tai-lieu-mau.pdf"), "file", "vi");
  });

  it("báo lỗi: quá 10 file (tính cả file đã có trong khay), không đuôi, rỗng, quá cỡ, file thường vào chùm ảnh", () => {
    assert.equal(pickProblem([f("a.jpg")], "photo", "vi"), null);
    assert.equal(pickProblem([f("a.pdf")], "file", "vi"), null);
    assert.match(pickProblem(Array.from({ length: 11 }, () => f("a.jpg")), "photo", "vi")!, /tối đa 10/);
    assert.match(pickProblem([f("a.jpg")], "photo", "vi", 10)!, /tối đa 10/);
    assert.match(pickProblem([f("khong-duoi")], "file", "vi")!, /đuôi/);
    assert.match(pickProblem([f("a.txt", 0)], "file", "vi")!, /rỗng/);
    assert.match(pickProblem([f("a.mp4", 600 * 1024 * 1024)], "file", "vi")!, /quá lớn/);
    assert.match(pickProblem([f("a.pdf")], "photo", "vi")!, /không phải ảnh/);
    assert.match(pickProblem([], "file", "vi")!, /Chưa chọn/);
  });

  it("dán / kéo thả: mỗi file tự xếp theo đuôi, trần 10 tính cả file đã nằm trong khay", () => {
    assert.equal(pasteProblem([f("anh-dan-mau.png"), f("tai-lieu-mau.pdf")], 0, "vi"), null);
    assert.match(pasteProblem([f("anh-dan-mau.png")], 10, "vi")!, /tối đa 10/);
    assert.match(pasteProblem([f("anh-dan-mau.png", 0)], 0, "vi")!, /rỗng/);
  });
});

describe("luật chọn file: câu báo tiếng Anh", () => {
  it("quá 10 file, không đuôi, rỗng, quá cỡ, không phải ảnh, chưa chọn", () => {
    assert.equal(pickProblem(Array.from({ length: 11 }, () => f("a.jpg")), "photo", "en"), "You can send up to 10 files at a time.");
    assert.equal(pickProblem([f("khong-duoi")], "file", "en"), '"khong-duoi" has no file extension - it\'s needed to tell the file type.');
    assert.equal(pickProblem([f("a.txt", 0)], "file", "en"), '"a.txt" is empty (0 bytes).');
    assert.equal(pickProblem([f("a.mp4", 600 * 1024 * 1024)], "file", "en"), '"a.mp4" is too large (max 500 MB).');
    assert.equal(pickProblem([f("a.pdf")], "photo", "en"), '"a.pdf" is not a photo - send it with Attach file.');
    assert.equal(pickProblem([], "file", "en"), "No file chosen.");
    assert.equal(pasteProblem([f("a.png")], 10, "en"), "You can send up to 10 files at a time.");
  });
});
