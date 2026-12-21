# Nhật ký thay đổi

## Chưa phát hành

- **Song ngữ, giai đoạn 3 (công cụ MCP)**: mọi chữ công cụ MCP trả cho model (mô tả tool + tham số, kết quả, lỗi, từ chối,
  sync_status, lời dặn chống prompt injection) nay là **tiếng Anh**; tên tool giữ nguyên. Lời dặn vẫn đủ ba ý và giữ nguyên
  thẻ bọc có nonce. Câu daemon ghi vào DB (lỗi gửi, lý do khóa khẩn cấp, sự kiện kết nối...) nay lưu bằng tiếng Anh
  (`BACKEND_TEXT_LANG = "en"`); giao diện tiếng Việt vẫn đọc ra tiếng Việt, dòng cũ tiếng Việt vẫn hiện đúng ở cả hai.
  Hướng dẫn tiếng Anh: `docs/user-guide.md`; README có phần tiếng Anh.
- **Song ngữ Anh / Việt, giai đoạn 1 (gateway)**: trang đăng nhập, không có quyền, chưa có tài khoản / chờ duyệt / tạm dừng,
  trang đồng ý OAuth, trang Quản trị (kể cả Nhật ký), trang 403 mạng văn phòng và lỗi JSON của gateway. Mặc định tiếng Anh;
  chọn "English | Tiếng Việt" ở góc trên phải (lưu `localStorage['kho.lang']` + cookie `lang`), chưa chọn thì theo ngôn ngữ
  trình duyệt. Email thông báo gửi cả hai thứ tiếng (tiếng Anh trước). Nhật ký gateway lưu thêm khóa + biến (cột `msg`) để
  hiện theo người xem; dòng cũ vẫn tiếng Việt. Lõi i18n: `src/shared/i18n/`. Dashboard và công cụ MCP: giai đoạn 2-3.
- **Baileys 7.2.3 -> 7.2.4** (chỉ thêm tính năng: tên người dùng WhatsApp, tin hẹn giờ của WhatsApp, gói sticker; khóa liên
  kết cũ dùng tiếp, không phải quét lại). Đã chạy: test L1-L4, canary thật trên số A (L6), Claude tester (L7), `e2e:server`.
- **Lấy lại ảnh / video / file cũ**: máy chủ WhatsApp chỉ giữ file khoảng 2 tuần; file cũ hơn (đợt lịch sử lúc liên kết)
  phải xin điện thoại gửi lên lại. Baileys chỉ tự xin khi máy chủ trả 404 / 410, link hết hạn thường trả mã khác nên file
  cũ từng hỏng hết (số thật: 763 file tháng 9-11). Nay xin lại với mọi lỗi 4xx của bước tải, cách nhau ít nhất 8 giây (như
  người bấm xem ảnh cũ). Điện thoại phải bật mạng; file đã xóa khỏi điện thoại đóng ở "hết hạn".
  `pnpm media:requeue-failed` đưa file đã hỏng ở bước tải vào hàng đợi lại.
- **Số chưa đọc khớp điện thoại**: lấy trạng thái đã đọc từ WhatsApp - số chưa đọc của từng hội thoại trong đợt lịch sử lúc
  liên kết, đọc / đánh dấu chưa đọc trên điện thoại, biên nhận "đã xem" của chính mình. Trước đây tin lịch sử đã đọc
  trên điện thoại vẫn hiện số đỏ, và đọc trên điện thoại không xóa số ở dashboard. WhatsApp chỉ gửi trạng thái cho hội
  thoại gần đây (số thật: 136 trên 229 hội thoại có tin); tin lịch sử ở hội thoại không có trạng thái coi là đã đọc.
- **Hội thoại lưu trữ**: theo cờ lưu trữ của WhatsApp, danh sách chính ẩn chúng; xem ở dòng "Đã lưu trữ" đầu danh sách.
  Tìm theo tên vẫn ra; số trên tab trình duyệt không tính hội thoại lưu trữ.
- **Sửa: ảnh cũ nhảy lên đầu, mất người gửi**: khi xin điện thoại tải lại file hết hạn, Baileys báo lại cả tin; kho từng
  ghi đè tin gốc (giờ gửi = giờ nhận, người gửi trong nhóm = mã nhóm). Nay bỏ qua. Sửa dữ liệu cũ: `pnpm replay-journal`
  (giờ "tin cuối" của hội thoại cũng được tính lại).
- **Sửa: hàng đợi tải file đứng**: chờ điện thoại gửi lại file tối đa 2 phút, luồng tải đứng 60 giây thì bỏ và thử lại sau
  (trước đây một file có thể giữ cả hàng đợi mãi).
- `sync_status` (MCP): bỏ câu "kho chỉ có tin từ lúc chạy listener" (đã sai từ khi có đồng bộ lịch sử), giải thích nguồn tin
  và trạng thái media.
- **Chạy chung server với zalo-mcp**: đổi tên container / volume `zmcp-*` -> `wamcp-*`, cổng gateway trên máy 3160 -> 3161,
  mạng 172.31.250.0/24 -> 172.31.251.0/24 (trước đây trùng hết với zalo-mcp: admin xóa người dùng bên WhatsApp có thể xóa
  nhầm dữ liệu người dùng Zalo cùng mã). Provisioner kiểm nhãn `wa-mcp.instance` trước mọi lệnh dừng / xóa.
- **Token MCP đổi đầu `zmcp_` -> `wmcp_`.** Token tạo ở bản 0.1.0 không dùng được nữa: tạo lại ở Cài đặt > Kết nối AI.
  Tên server trong đoạn cấu hình mẫu đổi `zalo-mcp` -> `wa-mcp`.
- **Sửa nhắc tên (@) trong nhóm**: trước đây luôn bị từ chối với mã WhatsApp (luật cũ của Zalo chỉ nhận mã toàn chữ số); ô
  gợi ý "@" trên dashboard trống. Nay nhận số, mã đầy đủ `...@s.whatsapp.net` hoặc LID đã biết số.
- Sửa tên tab trình duyệt ở trang Tài khoản WhatsApp, màu mục đang chọn trong menu ở giao diện tối.
- Dọn chữ "Zalo" / "nick" còn sót trong giao diện, mô tả tool cho Claude, ghi chú mã nguồn; bỏ mã chết của Zalo.
- `pnpm e2e:server`: chạy thử chế độ server trên Docker thật trước mỗi lần deploy.
- Thêm file nginx còn thiếu trong `deploy/`. Tên miền server: `whatsapp-mcp.dev.pebsteel.com`. Đã deploy lên n8n-staging
  (2026-12-20) với Google client riêng; IP văn phòng và admin chép từ zalo-mcp; mẫu sudo tạm `deploy/sudoers-claude-wa-mcp`.
- **Canary hằng ngày (L6)**: `pnpm live:canary` kiểm số A nối được, gửi một tin vào chat của chính A và kho nhận lại;
  `pnpm live:canary install` chạy 9:05 mỗi ngày (launchd), hỏng thì hiện thông báo macOS. CI mỗi thứ Hai mở issue khi
  Baileys có bản mới trên npm.
- **Claude làm tester (L7)**: `pnpm test:claude` chạy `claude -p` thật trên kho demo: tìm tin, soạn nháp đúng người, và
  không làm theo lệnh cài trong nội dung tin nhắn.

## 0.1.0 (2026-12-19)

Bản đầu tiên: đủ các tính năng của zalo-mcp cho WhatsApp, đã chạy thử trên số WhatsApp thật.

### Có gì

- **Kho tin**: lưu mọi tin, ảnh, file, cảm xúc, bản sửa, tin xóa với mọi người của một tài khoản WhatsApp (liên kết như
  WhatsApp Web, qua Baileys 7.2.3). Lịch sử điện thoại gửi lúc liên kết được lưu luôn. File tải và giải mã ngay khi tin tới.
- **Dashboard** (http://127.0.0.1:3210): đọc, tìm, trả lời, chuyển tiếp, thả cảm xúc, xóa với mọi người, hàng đợi gửi,
  hẹn giờ, nháp, tổng quan, nhiều số (mỗi lúc một số nghe tin), giao diện sáng / tối.
- **MCP cho Claude**: đọc (`list_threads`, `read_thread`, `search_messages`, `list_group_members`, `get_attachment`,
  `sync_status`) và gửi (`send_message`, `send_file`, `schedule_message`, `draft_message`, `send_batch`,
  `react_to_message`, `recall_message`, `list_outbox`, `cancel_outbox`, `lookup_phones`). Qua stdio (Claude Code / Claude
  Desktop) hoặc HTTP có token.
- **An toàn**: số mới ở chế độ Chỉ đọc; chỉ gửi cho người quen; gửi hàng loạt tắt sẵn; tra số tối đa 5 / ngày; khóa khẩn
  cấp (tự bật ở lỗi gửi đầu tiên); nội dung tin đưa cho Claude được đánh dấu không tin cậy; khóa đăng nhập mã hóa AES-256-GCM.
- **Đồng bộ đã đọc** theo đúng cài đặt "Thông báo đã xem" của tài khoản (đã kiểm cả bật và tắt trên WhatsApp thật).
- **Liên kết trong Terminal**: `pnpm wa:login` (mã QR đen trên nền trắng + trang QR trên trình duyệt, hoặc mã ghép).
- **Nhập "Xuất đoạn chat"** của iPhone / Android, kèm ảnh và file: `pnpm import:chat`.
- **Tự chạy khi đăng nhập macOS**: `pnpm autostart install`.
- **Chạy trên server** cho nhiều người: gateway đăng nhập Google + mỗi người một container (Docker).

### Đã kiểm

- 527 test tự động (chuẩn hóa tin, cả daemon trên WhatsApp giả, MCP qua stdio, dashboard qua Chrome headless), chạy trên
  Node 22 và 24 ở CI, cùng bản dựng Docker.
- Số thật: liên kết, đồng bộ lịch sử, mẫu sự kiện thật đã ẩn danh (test L1), vòng lặp A ↔ B bằng tay **13/13 bước**.

### Sửa nhờ chạy trên WhatsApp thật

- Tin xóa với mọi người, bản sửa, cuộc gọi nhỡ, thông báo nhóm bị bỏ qua: WhatsApp thật ghi mã loại bằng tên (`REVOKE`),
  bản giả ghi bằng số.
- Bản sửa từ điện thoại (dạng mã hóa riêng mới) không vào kho.
- Lệnh xóa với mọi người của Claude luôn bị từ chối (còn đòi mã chỉ Zalo có).
- `pnpm login` trùng lệnh có sẵn của pnpm (mở trang đăng nhập npm): đổi thành `pnpm wa:login`.
- Mã QR trong Terminal tối bị đảo màu, điện thoại không đọc được.

### Giới hạn đã biết

- Chưa có trình nhập cơ sở dữ liệu của ứng dụng WhatsApp trên máy Mac.
- Chưa có canary hằng ngày (L6) và lượt Claude làm tester (L7).
- WhatsApp có thể khóa số dùng công cụ không chính thức: dùng số phụ trước.
