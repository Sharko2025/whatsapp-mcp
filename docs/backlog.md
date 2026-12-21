# Backlog

Việc đã biết nhưng chưa làm, xếp theo mức cần. Mỗi mục: vấn đề, điều đã biết, hướng làm.

## Ảnh / video / file cũ không lấy lại được (từ 2026-12-20)

- **Vấn đề**: máy chủ WhatsApp chỉ giữ file khoảng 2 tuần. File cũ hơn trong đợt lịch sử lúc liên kết trả 403 / 410. Số thật:
  664 file (tháng 9–11) đang ở trạng thái "tạm dừng".
- **Đã biết** (PR #8–#10):
  - Xin điện thoại gửi lại (media retry, kèm người gửi trong nhóm) thì điện thoại gửi được.
  - Nhưng file mới là cùng nội dung, **mã hóa bằng khóa khác**: kích thước khớp, hash khác. Cả khóa gốc lẫn `messageSecret`
    đều không khớp MAC (`messageSecret` luôn trống). Baileys và whatsmeow đều giả định điện thoại giữ khóa cũ.
- **Hướng**:
  1. Tìm cách WhatsApp Web lấy khóa mới sau khi gửi lại (đọc whatsmeow / WA Web mới nhất, thử trên số A).
  2. Hoặc nhập "Xuất đoạn chat (kèm phương tiện)": cần **gắn ảnh vào tin đã có** (khớp giờ ±60 giây, người gửi, loại file;
     hiện lệnh nhập bỏ qua tin đã có nên ảnh thành tin trùng) và **nút tải file lên ở bản server** (hiện chỉ có lệnh
     `pnpm import:chat`). Xuất từng chat là thủ công, chỉ đáng làm khi cần vài chat quan trọng.
  3. Hoặc nhập từ WhatsApp Desktop trên Mac (thư mục Media + ChatStorage). Cần anh Lợi cho phép đọc cấu trúc DB.
- Mở lại hàng đợi khi có cách mới: `pnpm media:requeue-failed` (trong container `wamcp-u<số>`).

## Lỗi nhỏ thấy trên server

- **Kết nối liên kết chưa đóng hẳn**: sau khi quét QR khoảng 1 phút, log có `database is not open` và `failed to decrypt
  message`. Không mất tin (WhatsApp gửi lại cho phiên chính). Đóng hẳn socket liên kết trước khi đóng kho khóa.
- **DNS thỉnh thoảng lỗi** (`EAI_AGAIN` cho `mmg.whatsapp.net`) trong container. File tự thử lại, chưa thấy mất. Nếu lặp lại
  nhiều: đặt `dns` cho mạng `wa-mcp-net`.
- **Chữ `monospace` của WhatsApp hiện như chữ thường** trên dashboard: server có kiểu `mono` nhưng hợp đồng API và web
  chưa có (thấy khi dọn mã Zalo, PR #13).
- **Không thấy tiến trình đồng bộ lịch sử trên dashboard**: đồng bộ 9.300 tin xong trong 8 giây nhưng người dùng tưởng
  không chạy. Hiện "Đang nhận lịch sử… / Xong N tin" ở trang Tài khoản WhatsApp.

## Việc treo từ trước

- Dùng **tên người dùng (username)** của Baileys 7.2.4 (PR #12) để hiện tên cho người chỉ có mã ẩn danh (LID).
- Phần dạng Zalo còn lại sau PR #13 (đụng tới kho, nên để lượt riêng): `renewState` / `renewPending` của file đính kèm,
  `cliMsgId` trong kho thu hồi, `tempBytes` (thư mục mobile-sync, luôn 0).
- Cài canary hằng ngày trên Mac (`pnpm live:canary install`).
- Kiểm tra trên điện thoại mục 2 của `docs/kiem-tra-dien-thoai.md` (chưa làm lần nào).

## Thương hiệu Pebsteel còn dở (sau PR #16)

- **Giao diện tối** chưa theo chuẩn Pebsteel. `brand-50/100/200` ở chế độ tối vẫn là xanh lá cũ, còn rãnh công tắc là
  `dark:bg-slate-600`. Cần chọn bộ màu tối từ các sắc xanh Pebsteel.
- **Nút bị vô hiệu** ở dashboard dùng `disabled:opacity`, nên ra màu ngoài bảng màu. Đổi sang sắc xanh 10–30.
- **Chờ Marketing duyệt** 4 điểm lệch chuẩn: logo nhỏ hơn 100 px ở thanh trên và favicon, chữ phụ `#6B6662`, nút xóa
  màu đen, giao diện tối. Duyệt luôn số liệu "6000+ dự án / 50+ quốc gia" ở trang đăng nhập.
- **Link "HỖ TRỢ · CHÍNH SÁCH BẢO MẬT"** ở trang đăng nhập: chỉ gắn khi đã có trang thật.

## Song ngữ còn dở (sau PR #17–#26)

- Lệnh liên kết `pnpm wa:login` in "Daemon đang chạy". Đây là chữ CLI, theo quy ước vẫn để tiếng Việt, nhưng cả hai
  bản hướng dẫn đều trích câu này. Nếu người nước ngoài tự chạy CLI thì phải dịch.
- Bản tiếng Việt của nút xóa với mọi người ở Hộp thư gửi ghi "Thu hồi", còn các chỗ khác ghi "Xóa với mọi người". Chọn
  một cách gọi (`web/src/i18n/outbox.vi.ts`).
- Tin cũ (lưu trước PR #26) chỉ tìm được bằng chữ tiếng Việt, ví dụ "cuộc gọi nhỡ" thì ra, "missed call" thì không.
  Phát lại journal (`pnpm replay-journal`) sẽ đánh chỉ mục lại.
- "Emergency stop is ON" trong `src/mcp/send-now-and-await.ts` đã là tiếng Anh nhưng chưa nằm trong catalog.
