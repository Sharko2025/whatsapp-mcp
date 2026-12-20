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
