# Kiểm tra trên điện thoại trước mỗi lần phát hành (khoảng 15 phút)

Phần lớn wa-mcp được test tự động (L1-L4, không cần điện thoại). Tờ này là phần **chỉ mắt người trên điện thoại thật**
mới thấy, làm một lần trước mỗi bản phát hành.

Cần: điện thoại test (số A, đã liên kết vào `live-test-data/a`) và điện thoại cá nhân (B, **không** liên kết gì vào máy).

## 0. Tự động, không cần cầm điện thoại (khoảng 5 phút)

```bash
pnpm test && pnpm typecheck
pnpm live:canary        # số A nối được, gửi một tin vào chat của chính A, kho nhận lại
pnpm test:claude        # Claude dùng được tool, không làm theo lệnh cài trong tin nhắn
```

Cả ba phải đạt trước khi làm tiếp.

## 1. Vòng lặp A ↔ B (khoảng 10 phút)

```bash
pnpm live:loopback:manual
```

Làm theo chữ script in ra. Đạt khi dòng cuối là `13/13 bước đạt`. Kết quả lưu ở `live-test-data/reports/`.

Lượt đầu để **Thông báo đã xem** của điện thoại A **bật**; trước bản phát hành lớn chạy thêm một lượt với nó **tắt**
(bước cuối phải trả lời `k`: B không thấy tick xanh). Điện thoại cá nhân luôn bật Thông báo đã xem.

## 2. Những gì chỉ điện thoại cho thấy (khoảng 5 phút)

Chạy `DATA_DIR=live-test-data/a pnpm start`, mở dashboard (cổng 3210), rồi đánh dấu từng dòng:

- [ ] **Số chưa đọc trên điện thoại A hết** sau khi mở hội thoại đó trên dashboard (đồng bộ đã đọc đang bật).
- [ ] Tin gửi từ dashboard có `*đậm*` hiện **đậm** trên điện thoại B, không còn dấu `*`.
- [ ] Gửi **2-3 ảnh** một lượt từ dashboard: điện thoại B thấy đủ ảnh, đúng thứ tự, ảnh có **hình xem trước** (không mờ trắng).
- [ ] **Trả lời** một tin từ dashboard: điện thoại B thấy khung trích dẫn đúng tin gốc.
- [ ] **Chuyển tiếp** một tin từ dashboard sang B: điện thoại B thấy nhãn "Đã chuyển tiếp".
- [ ] Bấm **Khóa khẩn cấp** rồi gửi một tin: tin nằm lại ở Hàng đợi gửi, điện thoại B **không** nhận. Mở khóa: tin đi.
- [ ] Điện thoại A, **Thiết bị liên kết**: thấy đúng một thiết bị của wa-mcp, không có thiết bị lạ.

Dòng nào hỏng: ghi lại (ảnh chụp màn hình, giờ), tạo issue trước khi phát hành.
