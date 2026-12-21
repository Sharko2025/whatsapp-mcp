# wa-mcp

Kho lưu trữ mọi tin nhắn và file của **một tài khoản WhatsApp cá nhân**, kèm dashboard trên web và công cụ MCP để Claude đọc,
tìm và gửi tin. Đây là bản WhatsApp của zalo-mcp, **không phải** chatbot tự trả lời người khác.

> ⚠️ wa-mcp nói chuyện với WhatsApp qua [Baileys](https://github.com/WhiskeySockets/Baileys) (giao thức WhatsApp Web, không
> chính thức). WhatsApp có thể khóa số dùng công cụ không chính thức. Dùng **số phụ** trước, và giữ các giới hạn gửi mặc định.

## English

wa-mcp archives every message and file of **one personal WhatsApp account**, with a web dashboard and MCP tools so Claude
(or another AI app) can read, search and send messages for you. It is **not** a chatbot that replies to people on its own.
The dashboard is bilingual (English by default, Vietnamese as an option); the MCP tools answer in English.

> ⚠️ wa-mcp talks to WhatsApp through [Baileys](https://github.com/WhiskeySockets/Baileys) (the unofficial WhatsApp Web
> protocol). WhatsApp may ban numbers that use unofficial tools. Start with a **spare number** and keep the default sending
> limits.

Quick start (Node.js 22.13+, pnpm 11):

```bash
pnpm install
pnpm build:web
pnpm start            # daemon + dashboard at http://127.0.0.1:3210
```

Open the dashboard, create a password, then link your number with a QR code or a pairing code. New numbers start
**Read-only**; turn sending on in **Settings › WhatsApp accounts** when you are ready.

**User guide: [docs/user-guide.md](docs/user-guide.md)** (Vietnamese: [docs/huong-dan-su-dung.md](docs/huong-dan-su-dung.md)). Architecture: [docs/architecture.md](docs/architecture.md).
Server mode for many users: [deploy/RUNBOOK.md](deploy/RUNBOOK.md). The rest of this README is in Vietnamese.

## Trạng thái

| Mốc | Nội dung | Trạng thái |
|---|---|---|
| P0 | Khung chạy trên WhatsApp giả: kho, dashboard, hàng đợi gửi, MCP, test L1-L4 | xong |
| P1 | Số phụ A: liên kết, đồng bộ lịch sử, mẫu tin thật (ẩn danh) cho test L1 | xong |
| P2-P3 | Nhận tin + bề mặt đọc trên số thật | xong |
| P4 | Gửi tin thật + vòng lặp A ↔ B (`pnpm live:loopback:manual`) | xong, 13/13 |
| P5 | MCP HTTP + token, nhiều số, server (gateway, Docker) | có sẵn, đã test trên bản giả |
| P6 | Nhập file "Xuất đoạn chat" (iPhone, Android) | xong (`pnpm import:chat`) |
| P7 | Hướng dẫn, phát hành v0.1.0, canary hằng ngày (L6), Claude làm tester (L7) | xong ([v0.1.0](https://github.com/Sharko2025/whatsapp-mcp/releases/tag/v0.1.0); L6, L7 trên nhánh sau) |

**Hướng dẫn sử dụng: [docs/huong-dan-su-dung.md](docs/huong-dan-su-dung.md)** (tiếng Anh: [docs/user-guide.md](docs/user-guide.md)). Kiểm tra điện thoại trước mỗi bản phát hành:
[docs/kiem-tra-dien-thoai.md](docs/kiem-tra-dien-thoai.md). Thay đổi: [CHANGELOG.md](CHANGELOG.md).

Kiến trúc hiện tại: [docs/architecture.md](docs/architecture.md). Kế hoạch đầy đủ: [docs/plan.md](docs/plan.md). Nghiên cứu: [docs/research-whatsapp-options.md](docs/research-whatsapp-options.md).

## Cần gì

- Node.js 22.13 trở lên (dùng `node:sqlite`), pnpm 11
- Một số WhatsApp (nên là số phụ) và điện thoại mở WhatsApp ít nhất 14 ngày một lần (nếu không WhatsApp tự gỡ thiết bị liên kết)

## Chạy trên máy

```bash
pnpm install
pnpm build:web
pnpm start            # daemon + dashboard ở http://127.0.0.1:3210
```

Lần đầu mở dashboard: tạo mật khẩu, rồi **Cài đặt > Tài khoản WhatsApp > Liên kết bằng mã QR** (hoặc nhập số điện thoại để
lấy mã ghép 8 ký tự). Trên điện thoại: **Cài đặt > Thiết bị liên kết > Liên kết thiết bị**.

- Liên kết trong terminal (server, SSH): `pnpm stop`, rồi `pnpm wa:login` (mã QR) hoặc `pnpm wa:login -- 84901234567` (mã ghép).
- Tự chạy khi đăng nhập macOS: `pnpm autostart install` (gỡ: `pnpm autostart uninstall`).
- Dừng: `pnpm stop`. Quên mật khẩu dashboard: `pnpm reset-password`.

Số mới liên kết luôn ở chế độ **Chỉ đọc**: lưu tin nhưng không gửi gì. Mở gửi tin trên dashboard khi đã sẵn sàng.

## Nối với Claude

**Claude Code / Claude Desktop (stdio)** - gọi thẳng `node` (không qua `pnpm`: dòng chào của pnpm làm hỏng kênh stdio):

```bash
claude mcp add whatsapp -- node /đường/dẫn/wa-mcp/node_modules/tsx/dist/cli.mjs --disable-warning=ExperimentalWarning /đường/dẫn/wa-mcp/src/bin/run-mcp-stdio-server.ts
```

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

**HTTP** (`/mcp`, kèm token): tạo token ở **Cài đặt > Kết nối AI (MCP)**; trang đó có sẵn đoạn cấu hình để chép.

Tool đọc: `list_threads`, `read_thread`, `search_messages`, `list_group_members`, `get_attachment`, `sync_status`.
Tool gửi: `send_message`, `send_file`, `schedule_message`, `draft_message`, `send_batch`, `react_to_message`,
`recall_message` (xóa với mọi người), `list_outbox`, `cancel_outbox`, `lookup_phones`. Chuyển tiếp tin làm trên dashboard.

## Luật an toàn (cố ý chặt hơn Zalo)

- Tin lẻ chỉ tới **hội thoại đã có trong kho** hoặc người **trong danh bạ điện thoại**; người lạ bị từ chối.
- Gửi lô **tắt mặc định** (trần ngày = 0); tra số có dùng WhatsApp không: tối đa 5 số / ngày, cách nhau 60-180 giây.
- **Lỗi gửi đầu tiên bật khóa khẩn cấp**; khóa khẩn cấp giữ lại mọi tin cho tới khi người dùng mở trên dashboard.
- Nội dung tin trả cho Claude được bọc là **dữ liệu không tin cậy** (chống prompt injection); Claude không làm theo yêu cầu
  nằm trong tin nhắn.
- File đính kèm tải và giải mã **ngay khi tin tới** (WhatsApp xóa file trên máy chủ sau một thời gian).
- Dữ liệu nằm hết trong `data/` (khóa liên kết mã hóa AES-256-GCM). **Không bao giờ commit `data/`, `.env` hay file khóa.**

## Phát triển

```bash
pnpm test             # toàn bộ test (L1-L3), không cần mạng hay điện thoại
pnpm typecheck
pnpm seed-demo        # kho demo (tin, nhóm, file, cảm xúc) ở DATA_DIR
WHATSAPP_FAKE=true pnpm start   # daemon trên WhatsApp GIẢ: bấm Liên kết là xong ngay
pnpm e2e:shots        # L4: Chrome headless đi các luồng chính của dashboard, chụp màn hình vào ./e2e-shots
```

Các tầng test (chi tiết ở docs/plan.md):

- L1: chuẩn hóa tin WhatsApp -> dòng trong kho (`src/whatsapp/normalize-whatsapp-message.test.ts`)
- L2: cả daemon trên WhatsApp giả: liên kết, lịch sử, tin tới, media, cổng gửi, kill switch (`src/whatsapp/whatsapp-daemon-e2e.test.ts`)
- L3: đúng lệnh `pnpm mcp` qua stdio trên kho demo (`src/e2e/mcp-stdio-e2e.test.ts`)
- L4: dashboard qua Chrome headless (`e2e/dashboard-shots.mts`)
- Chế độ server trên Docker thật: `pnpm e2e:server` (gateway + provisioner + container người dùng, tự dọn)
- L5 (số thật, cần điện thoại): vòng lặp gửi giữa số A và B (`pnpm live:loopback:manual`, xem docs/kiem-tra-dien-thoai.md)
- L6: canary hằng ngày trên số A (`pnpm live:canary`, `pnpm live:canary install` để chạy 9:05 mỗi ngày) - chỉ nhắn vào chat
  của chính A; CI mỗi thứ Hai mở issue khi Baileys có bản mới (`.github/workflows/baileys-watch.yml`)
- L7: Claude làm tester (`pnpm test:claude`): `claude -p` thật trên kho demo - tìm tin, soạn nháp đúng người, không làm theo
  lệnh cài trong tin nhắn (tốn lượt dùng Claude, khoảng $0.3-0.5 một lượt)

### Chạy thử với số thật (P1, P4)

Thư mục `live-test-data/` (đã nằm trong `.gitignore`) giữ hai số phụ, tách khỏi `data/` dùng hằng ngày.

```bash
# Một lần (cần điện thoại): quét mã QR / nhập mã ghép bằng WhatsApp của số phụ A
DATA_DIR=live-test-data/a pnpm wa:login

# P1: chạy số A một lúc để nhận lịch sử, rồi đo và ghi mẫu sự kiện (đã ẩn danh) cho test L1
DATA_DIR=live-test-data/a pnpm start            # Ctrl+C sau khi đợt lịch sử xong
DATA_DIR=live-test-data/a pnpm live:report      # số liệu: lịch sử, media hết hạn, LID, kết nối (không có nội dung tin)
DATA_DIR=live-test-data/a pnpm live:record-fixtures   # tự soát lộ dữ liệu; vẫn đọc lại file trước khi commit

# P4 (L5): B nhắn mọi loại tin cho A, A trả lời qua MCP, kiểm đồng bộ đã đọc. B là một trong hai:
pnpm live:loopback:manual   # điện thoại CÁ NHÂN của bạn, không liên kết gì: script bảo gửi gì, tự kiểm A, hỏi bạn thấy gì (~10 phút)
pnpm live:loopback          # số phụ thứ hai, tự động hoàn toàn: trước đó DATA_DIR=live-test-data/b pnpm wa:login, A và B lưu danh bạ nhau
```

Nhập tin cũ hơn phần lịch sử điện thoại gửi: trên điện thoại **Xuất đoạn chat > Kèm phương tiện**, chép file về máy rồi
`pnpm import:chat <file.zip> --thread "<tên hội thoại>" --me "<tên WhatsApp của bạn>"` (thêm `--dry-run` để xem trước).

Chạy cho nhiều người trên server (gateway đăng nhập Google + provisioner, mỗi người một container): xem
[deploy/RUNBOOK.md](deploy/RUNBOOK.md) và `docker-compose.server.yml`.

## Giấy phép

MIT. Baileys (MIT) là thư viện npm, ghim đúng phiên bản; không sao chép mã giao thức WhatsApp vào repo này.
