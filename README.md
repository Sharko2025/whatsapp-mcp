# wa-mcp

Kho lưu trữ mọi tin nhắn và file của **một tài khoản WhatsApp cá nhân**, kèm dashboard trên web và công cụ MCP để Claude đọc,
tìm và gửi tin. Đây là bản WhatsApp của zalo-mcp, **không phải** chatbot tự trả lời người khác.

> ⚠️ wa-mcp nói chuyện với WhatsApp qua [Baileys](https://github.com/WhiskeySockets/Baileys) (giao thức WhatsApp Web, không
> chính thức). WhatsApp có thể khóa số dùng công cụ không chính thức. Dùng **số phụ** trước, và giữ các giới hạn gửi mặc định.

## Trạng thái

| Mốc | Nội dung | Trạng thái |
|---|---|---|
| P0 | Khung chạy trên WhatsApp giả: kho, dashboard, hàng đợi gửi, MCP, test L1-L4 | xong (nhánh `p0-skeleton`) |
| P1 | Chạy thử với số phụ A: liên kết, ghi mẫu tin thật (ẩn danh), đo đồng bộ lịch sử / media / LID | **cần điện thoại** |
| P2-P3 | Nhận tin + bề mặt đọc trên số thật | sau P1 |
| P4 | Gửi tin thật + test vòng lặp với số phụ B | **cần điện thoại** |
| P5-P7 | MCP HTTP, nhiều số, server, nhập dữ liệu cũ, phát hành | sau P4 |

Kế hoạch đầy đủ: [docs/plan.md](docs/plan.md). Nghiên cứu: [docs/research-whatsapp-options.md](docs/research-whatsapp-options.md).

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

- Liên kết trong terminal (server, SSH): `pnpm stop`, rồi `pnpm login` (mã QR) hoặc `pnpm login -- 84901234567` (mã ghép).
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
- L5-L7 (số thật, cần điện thoại): vòng lặp gửi giữa số A và B, chạy canary, `claude -p` gọi MCP

Chạy cho nhiều người trên server (gateway đăng nhập Google + provisioner, mỗi người một container): xem
[deploy/RUNBOOK.md](deploy/RUNBOOK.md) và `docker-compose.server.yml`.

## Giấy phép

MIT. Baileys (MIT) là thư viện npm, ghim đúng phiên bản; không sao chép mã giao thức WhatsApp vào repo này.
