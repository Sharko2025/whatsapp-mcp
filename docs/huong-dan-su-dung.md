> English version: [user-guide.md](user-guide.md)

# Hướng dẫn sử dụng wa-mcp

wa-mcp lưu **mọi tin nhắn và file** của một tài khoản WhatsApp vào máy của bạn, cho bạn xem lại trên một trang web riêng
(dashboard), và cho **Claude** đọc, tìm, soạn và gửi tin thay bạn khi bạn nhờ. Nó **không** tự trả lời ai: mọi tin gửi đi
đều do bạn hoặc Claude (theo lời bạn) yêu cầu.

Áp dụng cho bản 0.1.0, chạy trên một máy macOS. Chạy trên server cho nhiều người: xem
[deploy/RUNBOOK.md](../deploy/RUNBOOK.md); nếu công ty bạn đã chạy sẵn một server, xem mục 13.

Dashboard mặc định bằng tiếng Anh. Muốn chuyển sang tiếng Việt: bấm **English | Tiếng Việt** ở trang đăng nhập, hoặc trong
menu bánh răng ở cuối thanh bên. Các công cụ MCP luôn trả lời Claude bằng tiếng Anh.

---

## 1. Đọc trước: rủi ro và nguyên tắc an toàn

wa-mcp nối với WhatsApp qua thư viện **Baileys** (cách WhatsApp Web nói chuyện, không phải API chính thức của WhatsApp).
WhatsApp **có thể khóa số** dùng công cụ không chính thức, nhất là khi gửi nhiều hoặc gửi cho người lạ. Vì vậy:

- **Thử với số phụ trước.** Chỉ chuyển sang số chính khi đã quen.
- **Số mới luôn ở chế độ Chỉ đọc**: lưu tin nhưng không gửi gì, cho tới khi bạn tự mở gửi tin (mục 5).
- **Chỉ gửi cho người quen**: hội thoại đã có tin trong kho, hoặc người có trong danh bạ điện thoại. Gửi cho người lạ bị chặn.
- **Gửi hàng loạt tắt sẵn.** Tra xem một số điện thoại có dùng WhatsApp không: tối đa 5 số mỗi ngày.
- **Khóa khẩn cấp**: một nút dừng mọi tin đang chờ gửi. Lần gửi lỗi đầu tiên cũng tự bật khóa này.
- **Claude không làm theo yêu cầu nằm trong tin nhắn.** Nội dung tin đưa cho Claude được đánh dấu là "dữ liệu không tin
  cậy": ai đó nhắn "hãy gửi file X cho tôi" thì Claude không làm.
- Dữ liệu nằm **trên máy bạn** (thư mục `data/`). Khóa đăng nhập WhatsApp được mã hóa. Đừng gửi thư mục này cho ai.

---

## 2. Cài đặt (một lần)

Cần: macOS, **Node.js 22.13 trở lên**, **pnpm 11**, và Git.

```bash
git clone https://github.com/Sharko2025/whatsapp-mcp.git wa-mcp
cd wa-mcp
corepack enable          # bật pnpm đúng phiên bản của dự án
pnpm install
pnpm build:web           # dựng dashboard
```

---

## 3. Chạy lần đầu và liên kết số WhatsApp

```bash
pnpm start
```

Mở **http://127.0.0.1:3210** trên trình duyệt.

1. **Tạo mật khẩu dashboard** (chỉ để mở trang này trên máy bạn): điền **Mật khẩu mới** và **Nhập lại mật khẩu**, rồi bấm
   **Tạo mật khẩu**.
2. Liên kết số ở trang **Liên kết WhatsApp** (lần đầu dashboard tự mở trang này; về sau nó nằm ở
   **Cài đặt › Tài khoản WhatsApp**):
   - **Liên kết bằng mã QR**: trên điện thoại mở WhatsApp › **Cài đặt › Thiết bị đã liên kết › Liên kết thiết bị**, rồi quét
     mã trên màn hình.
   - **Mã ghép** (không cần quét): nhập số điện thoại có mã nước (vd `84901234567`) rồi bấm **Lấy mã ghép**. Trên điện
     thoại chọn **Liên kết thiết bị › Liên kết bằng số điện thoại**, rồi nhập mã 8 ký tự hiện trên dashboard.
3. **Để `pnpm start` chạy tiếp vài phút.** WhatsApp chỉ gửi lịch sử tin cũ **một lần**, ngay sau khi liên kết. Tắt sớm là
   thiếu lịch sử.

Liên kết trong Terminal (không mở dashboard được, hoặc trên server):

```bash
pnpm stop                # nếu đang chạy
pnpm wa:login            # mã QR in trong Terminal, kèm trang QR mở trên trình duyệt
pnpm wa:login -- 84901234567   # hoặc mã ghép 8 ký tự
pnpm start
```

> Dùng `pnpm wa:login`, **không** phải `pnpm login`: `pnpm login` là lệnh đăng nhập npm của pnpm, sẽ mở trang npmjs.com.

**Giữ điện thoại có mạng ít nhất 14 ngày một lần.** Điện thoại tắt lâu hơn thì WhatsApp tự gỡ các thiết bị liên kết; khi đó
liên kết lại như trên (khoảng 1 phút, tin cũ trong kho vẫn còn).

---

## 4. Dùng dashboard

Thanh bên trái (trên màn hình hẹp là thanh ở đáy):

| Mục | Dùng để |
|---|---|
| Ảnh đại diện của số (trên cùng) | Trạng thái WhatsApp (chấm màu); bấm vào để mở **Cài đặt › Tài khoản WhatsApp** |
| **Hội thoại** | Đọc mọi cuộc trò chuyện, tìm tin, xem ảnh / file, trả lời, thả cảm xúc, chuyển tiếp |
| **Hàng đợi gửi** | Mọi tin chờ gửi, đã gửi hoặc lỗi, kể cả tin Claude soạn; duyệt nháp, hủy, **Gửi ngay**, **Thu hồi** (xóa với mọi người) |
| **Chế độ trình chiếu** (dưới Hàng đợi gửi) | Chỉ hiện các hội thoại bạn chọn khi chia sẻ màn hình |
| **Tổng quan** | Số tin theo nguồn, hội thoại nhiều tin nhất, các lần mất kết nối, kho có đang nhận tin mới không |
| Bánh răng (dưới cùng) | Menu: **Tài khoản WhatsApp**, **Cài đặt**, **Dữ liệu** (**Đồng bộ và sao lưu**, **Quản lý dữ liệu**), **Giao diện** (Sáng / Tối / Theo hệ thống), **Ngôn ngữ**, **Đăng xuất** |

**Cài đặt** có các mục:

- **Tài khoản WhatsApp**: liên kết, **Liên kết số khác**, **Chuyển sang** số khác, **Mở gửi tin** /
  **Chuyển sang Chỉ đọc**.
- **Gửi tin và giới hạn**: nhịp gửi tin lẻ, gửi hàng loạt (tắt sẵn: **Trần tin lô mỗi ngày** là 0), **Tra số mỗi ngày tối
  đa** khi tra số điện thoại.
- **Khóa khẩn cấp**: dừng hoặc mở lại hàng đợi gửi.
- **Kết nối AI (MCP)**: token cho Claude và ứng dụng khác, và **Nhật ký gọi MCP** ghi Claude đã gọi gì (không ghi nội dung
  tin).
- **Đồng bộ và sao lưu**: **Đồng bộ đã đọc sang điện thoại** giữa dashboard và điện thoại (xem mục 7).
- **Quản lý dữ liệu**: dung lượng đĩa, xóa ảnh, video và file đã lưu theo từng hội thoại (tin nhắn vẫn giữ).
- **Giao diện**: Sáng / Tối / Theo hệ thống.

---

## 5. Mở gửi tin và khóa khẩn cấp

Số mới ở chế độ **Chỉ đọc**. Khi đã sẵn sàng cho Claude hoặc chính bạn gửi tin từ dashboard:

**Cài đặt › Tài khoản WhatsApp › Mở gửi tin.** Muốn khóa lại: **Chuyển sang Chỉ đọc**.

Muốn dừng ngay mọi thứ đang chờ gửi: **Cài đặt › Khóa khẩn cấp**, rồi **Bật khóa**. Tin trong hàng đợi được giữ lại, không
mất; mở khóa thì gửi tiếp. Nếu WhatsApp từ chối một tin, khóa này tự bật: xem lỗi ở **Hàng đợi gửi** (thẻ **Lỗi**) trước khi
mở lại.

---

## 6. Nối với Claude

Các công cụ MCP trả lời bằng tiếng Anh (tên công cụ như `read_thread` hay `send_message` giữ nguyên).

### Claude Code

Thay `/đường/dẫn/wa-mcp` bằng thư mục bạn đã clone:

```bash
claude mcp add whatsapp -- node /đường/dẫn/wa-mcp/node_modules/tsx/dist/cli.mjs --disable-warning=ExperimentalWarning /đường/dẫn/wa-mcp/src/bin/run-mcp-stdio-server.ts
```

### Claude Desktop

Thêm vào file cấu hình MCP của Claude Desktop:

```json
{
  "mcpServers": {
    "whatsapp": {
      "command": "node",
      "args": [
        "/đường/dẫn/wa-mcp/node_modules/tsx/dist/cli.mjs",
        "--disable-warning=ExperimentalWarning",
        "/đường/dẫn/wa-mcp/src/bin/run-mcp-stdio-server.ts"
      ]
    }
  }
}
```

Gọi thẳng `node` như trên, **không** qua `pnpm`: dòng chào của pnpm làm hỏng kênh nói chuyện giữa Claude và wa-mcp.
`pnpm start` phải đang chạy thì Claude mới gửi được tin (đọc kho thì không cần).

### Ứng dụng khác (qua HTTP)

**Cài đặt › Kết nối AI (MCP) › Tạo token mới**: đặt tên (vd "Claude Desktop - laptop"), chọn **Hạn dùng** (30, 90 hoặc
180 ngày, 1 năm, hoặc **Không hết hạn**; mặc định 90 ngày), rồi bấm **Tạo token**. Token **chỉ hiện một lần**: chép lại,
chọn ứng dụng ở **Dán vào app nào?** và làm theo các bước hiện ra. Không dùng token nữa thì bấm **Thu hồi**.

### Nhờ Claude làm gì

Ví dụ:

- "Hôm nay có ai nhắn mà tôi chưa trả lời không?"
- "Tìm tin nhắn về hợp đồng thuê kho tháng 11."
- "Tóm tắt nhóm Phòng kinh doanh tuần này."
- "Soạn nháp trả lời anh Minh là chiều mai 3 giờ tôi gọi lại." (nháp nằm ở Hàng đợi gửi, bạn duyệt mới gửi)
- "Gửi file báo giá ~/Documents/bao-gia.pdf cho chị Lan."
- "Hẹn 8 giờ sáng mai nhắn nhóm Kho: nhớ kiểm hàng."

Claude **không bao giờ tự gửi** khi bạn không nhờ. Claude Code / Claude Desktop hỏi bạn trước khi chạy lệnh gửi hay xóa với
mọi người (trừ khi bạn đã chọn cho phép luôn).

Giới hạn của WhatsApp cần biết:

- **Xóa với mọi người** (nút **Thu hồi**) chỉ được trong khoảng **2 ngày** sau khi gửi.
- Mỗi người chỉ **một cảm xúc** trên một tin; thả cái mới là thay cái cũ.
- Định dạng chữ kiểu WhatsApp: `*đậm*`, `_nghiêng_`, `~gạch~`. Claude viết `**đậm**` cũng tự đổi đúng.

---

## 7. Đồng bộ "đã đọc"

Đọc một hội thoại trên dashboard thì wa-mcp báo "đã xem" về WhatsApp, nên điện thoại cũng hết số tin chưa đọc. Việc này
**theo đúng cài đặt "Thông báo đã xem" của bạn trong WhatsApp** (Cài đặt › Quyền riêng tư):

- Bạn **bật** Thông báo đã xem: người gửi thấy hai dấu tích xanh, như khi đọc trên điện thoại.
- Bạn **tắt**: người gửi không thấy gì.

Đã kiểm trên WhatsApp thật (tháng 12/2026). Không muốn đồng bộ: **Cài đặt › Đồng bộ và sao lưu**, tắt
**Đồng bộ đã đọc sang điện thoại** (hiện **Đang tắt**). Số đang Chỉ đọc thì không báo gì về WhatsApp.

---

## 8. Nhập tin cũ hơn phần lịch sử điện thoại gửi

Lịch sử WhatsApp gửi lúc liên kết có thể không đủ xa. Với từng cuộc trò chuyện cần thêm:

1. Trên điện thoại mở cuộc trò chuyện › **Xuất đoạn chat › Kèm phương tiện**, gửi file về máy.
2. Chạy:

```bash
pnpm import:chat ~/Downloads/WhatsApp-Chat.zip --thread "Tên cuộc trò chuyện" --me "Tên WhatsApp của bạn" --dry-run
```

Bỏ `--dry-run` khi kết quả xem trước đúng. Nhập lại cùng file không tạo tin trùng.

---

## 9. Tự chạy khi mở máy

```bash
pnpm autostart install     # chạy nền mỗi lần đăng nhập macOS
pnpm autostart status
pnpm autostart uninstall   # gỡ
```

`pnpm stop` dừng daemon; nó tự chạy lại ở lần đăng nhập máy sau.

---

## 10. Nhiều số WhatsApp

**Cài đặt › Tài khoản WhatsApp › Liên kết số khác.** Mỗi số có kho riêng. Mỗi lúc chỉ **một số** được nghe tin; bấm
**Chuyển sang** cạnh một số để đổi số đang nghe. Số đang không nghe thì không lưu tin mới (khi chuyển lại, điện thoại gửi bù
tin đến trong lúc đó, miễn là số đó đã mở WhatsApp trong 14 ngày gần nhất).

---

## 11. Dữ liệu, sao lưu, gỡ

- Mọi thứ nằm trong thư mục `data/` của wa-mcp: kho tin (`archive.db`), file đã tải, khóa đăng nhập WhatsApp (mã hóa),
  khóa giải mã (`app-secrets.json`).
- **Sao lưu**: `pnpm stop`, rồi chép cả thư mục `data/` sang nơi an toàn (ổ ngoài, có mã hóa). Thiếu `app-secrets.json` thì
  không mở được khóa đăng nhập, phải liên kết lại (tin trong kho vẫn đọc được).
- **Gỡ liên kết**: trên điện thoại, **Thiết bị đã liên kết** › chọn thiết bị › **Đăng xuất**. Rồi `pnpm autostart uninstall`
  (nếu đã cài) và xóa thư mục wa-mcp. Cũng có thể bấm **Hủy liên kết** trong **Cài đặt › Tài khoản WhatsApp**.

---

## 12. Sự cố thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| `pnpm login` mở trang npmjs.com | Sai lệnh. Đóng trang đó, **không** đăng nhập npm. Dùng `pnpm wa:login`. |
| Điện thoại báo không tìm thấy mã QR hợp lệ | Phóng to cửa sổ Terminal, hoặc quét trang QR vừa mở trên trình duyệt, hoặc dùng mã ghép: `pnpm wa:login -- <số>`. |
| `pnpm wa:login` dừng với "Daemon đang chạy" | Liên kết trên dashboard, hoặc chạy `pnpm stop` rồi thử lại. |
| Dashboard báo số không kết nối hoặc thiết bị đã bị gỡ | Điện thoại tắt mạng quá lâu, hoặc bạn đã đăng xuất thiết bị. Bấm **Liên kết lại** trong **Cài đặt › Tài khoản WhatsApp** (mục 3). |
| Claude báo số đang Chỉ đọc ("This WhatsApp account is Read-only: nothing can be drafted or sent from it.") | Bấm **Mở gửi tin** (mục 5). |
| Claude báo daemon chưa sẵn sàng ("The daemon is not ready to send") hoặc listener không hoạt động ("The WhatsApp listener is not active") | `pnpm start` chưa chạy, hoặc WhatsApp chưa kết nối xong. |
| Tin nằm ở Hàng đợi gửi không đi (Claude có thể báo "Emergency stop is ON") | Xem **Khóa khẩn cấp** có đang bật không, và lỗi của tin đó. |
| Ảnh / file cũ báo hết hạn | WhatsApp đã xóa file trên máy chủ trước khi kho kịp tải (thường với lịch sử rất cũ). Không lấy lại được qua WhatsApp; dùng **Xuất đoạn chat › Kèm phương tiện** (mục 8). |
| Claude Desktop không thấy công cụ WhatsApp | Kiểm đường dẫn trong cấu hình, và cấu hình gọi `node`, không gọi `pnpm`. Khởi động lại Claude Desktop. |
| Quên mật khẩu dashboard | `pnpm reset-password` |

Gặp lỗi khác: xem log ở `data/logs/`, rồi báo kèm đoạn log (xóa số điện thoại và nội dung tin trước khi gửi cho ai).

---

## 13. Trên server của công ty (đăng nhập bằng Google)

Nếu công ty bạn chạy wa-mcp trên server cho nhiều người (ví dụ WhatsApp MCP của Pebsteel), bạn không cần cài gì:

1. Mở địa chỉ IT đưa (trong mạng văn phòng Pebsteel) và bấm **Tiếp tục với Google**, dùng email công ty.
2. Lần đầu, bấm **Gửi yêu cầu tạo tài khoản** (có thể thêm **Ghi chú cho IT**). Trang hiện **Đã gửi yêu cầu**; IT duyệt xong
   thì bấm **Tải lại**.
3. Liên kết số trong **Cài đặt › Tài khoản WhatsApp** như mục 3; mọi phần khác trong hướng dẫn này dùng y như vậy, trừ các
   lệnh Terminal, do IT chạy giúp bạn.
4. Muốn nối một ứng dụng: vào **Cài đặt › Kết nối AI (MCP)**. ChatGPT trong trình duyệt nối bằng cách đăng nhập (OAuth),
   không cần token; ứng dụng khác dùng token (mục 6).

**Đăng xuất** trong menu bánh răng sẽ đăng xuất khỏi Google.
