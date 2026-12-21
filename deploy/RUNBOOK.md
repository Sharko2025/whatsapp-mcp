# Deploy WhatsApp MCP lên n8n-staging

| | |
|---|---|
| Máy | `n8n-staging` 101.99.25.162, Ubuntu 22.04, Docker 28 + Compose v2, nginx 1.18, certbot 1.21. Dùng chung với khoảng 27 container khác |
| Tên miền | `whatsapp-mcp.dev.pebsteel.com` (Route 53, bản ghi A trỏ thẳng về máy, không qua proxy) |
| SSH | `ssh -F ~/ClaudeOps/ssh/config n8n` (user `ubuntu`, key `claude_vtf_ed25519`) |
| Code | `~/wa-mcp`: bản `git archive` của `origin/main`, đẩy từ máy anh Lợi. Commit đang chạy ghi trong `~/wa-mcp/REVISION` |
| Image | `wa-mcp:current` (build ngay trên máy). Một image cho cả gateway, provisioner và container từng người |
| Dịch vụ | `wa-gateway` (127.0.0.1:3161; cổng 3160 là của zalo-gateway), `wamcp-provisioner` (không mở cổng), `wamcp-u<số>` (mỗi người một container, do provisioner tạo). Mạng `wa-mcp-net` 172.31.251.0/24 (zalo-mcp dùng 172.31.250.0/24) |
| Cấu hình bí mật | `~/wa-mcp/.env.gateway` (quyền 600). Không commit, không in giá trị ra màn hình |
| Dữ liệu | Volume `wa-mcp-gateway-data` (gateway.db, khóa mã hóa) và `wamcp-data-u<số>` (kho của từng người). Sao lưu: backlog (S3) |

Quy tắc: mỗi lần chạy, anh Lợi duyệt plan trước; Claude thực hiện. Lệnh đụng nginx luôn chạy `nginx -t` trước `reload`
(reload không ngắt kết nối của site khác).

## 0. Trước mỗi lần deploy (trên máy anh Lợi)

```bash
pnpm test && pnpm typecheck
pnpm e2e:server   # Docker thật: gateway + provisioner + container người dùng, đúng image sẽ đưa lên (khoảng 5 phút)
```
Cả hai phải đạt. `e2e:server` tự dọn sạch, chỉ đụng container / volume có nhãn `wa-mcp.instance`.

Máy dùng chung với zalo-mcp: mọi tên của wa-mcp tách riêng (`wa-gateway`, `wamcp-*`, cổng 3161, mạng 172.31.251.0/24),
và provisioner từ chối dừng / xóa container hay volume không mang nhãn `wa-mcp.instance` của chính nó.

## 1. Đưa code lên

```bash
git fetch origin
OLD=$(ssh -F ~/ClaudeOps/ssh/config n8n 'cat ~/wa-mcp/REVISION 2>/dev/null')
git archive --format=tar origin/main | ssh -F ~/ClaudeOps/ssh/config n8n 'mkdir -p ~/wa-mcp && tar -x -C ~/wa-mcp'
# tar không xóa file: xóa các file repo đã bỏ kể từ bản đang chạy (chỉ đường dẫn tương đối trong ~/wa-mcp)
[ -n "$OLD" ] && git diff --name-only --diff-filter=D "$OLD" origin/main | ssh -F ~/ClaudeOps/ssh/config n8n \
  'cd ~/wa-mcp && while read -r f; do case "$f" in ""|/*|*..*) continue;; esac; rm -f -- "$f"; done'
git rev-parse origin/main | ssh -F ~/ClaudeOps/ssh/config n8n 'cat > ~/wa-mcp/REVISION'
```
Hoàn tác: `rm -rf ~/wa-mcp` (chỉ khi chưa chạy dịch vụ). `.env.gateway` không nằm trong repo nên không bị đụng.

## 2. Build image

```bash
cd ~/wa-mcp && docker build -t wa-mcp:current --build-arg APP_REVISION=$(cat REVISION) --build-arg APP_BUILT_AT=$(date -u +%FT%TZ) .
```

## 3. `.env.gateway` (chỉ làm lần đầu)

Google client **riêng** của wa-mcp (Google Cloud project `ai-mcp`, loại Web, redirect
`https://whatsapp-mcp.dev.pebsteel.com/auth/callback`), lưu ở `~/ClaudeOps/wa-mcp/google-oauth.env` (quyền 600) trên máy anh
Lợi, gửi qua stdin của SSH. IP văn phòng, tên miền email và admin chép từ `~/zalo-mcp/.env.gateway` trên cùng máy (anh Lợi duyệt
2026-12-20). Khóa `SESSION_SECRET`, `PROVISIONER_SECRET` sinh mới. Không giá trị nào hiện ra màn hình. Mẫu: `.env.gateway.example`.

```bash
ssh -F ~/ClaudeOps/ssh/config n8n 'set -e; cd ~/wa-mcp; test ! -e .env.gateway; umask 077; G=$(cat); {
  echo "PUBLIC_URL=https://whatsapp-mcp.dev.pebsteel.com"
  printf "%s\n" "$G" | grep -E "^GOOGLE_CLIENT_(ID|SECRET)="
  grep -E "^(OFFICE_IPS|ALLOWED_EMAIL_DOMAINS|BOOTSTRAP_ADMINS)=" ~/zalo-mcp/.env.gateway
  echo "SESSION_SECRET=$(openssl rand -hex 32)"
  echo "PROVISIONER_SECRET=$(openssl rand -hex 32)"
  echo "MCP_RESOURCE_METADATA=true"
  echo "MCP_RESOURCE_NAME=Pebsteel WhatsApp MCP"
  echo "OAUTH_ALLOWED_HOSTS=chatgpt.com,openai.com,claude.ai,claude.com"
  echo "DEV_LOGIN=false"
} > .env.gateway; chmod 600 .env.gateway' < ~/ClaudeOps/wa-mcp/google-oauth.env
```
Kiểm tra (chỉ in tên khóa / dấu vân tay): `sed -n 's/^\([A-Z_]*\)=.*/\1/p' .env.gateway` đủ 12 khóa;
`grep -c '^DEV_LOGIN=false$' .env.gateway` ra 1; `grep -E '^GOOGLE_CLIENT_' … | shasum` trên hai máy trùng nhau.

## 4. Chạy gateway + provisioner

```bash
cd ~/wa-mcp && DOCKER_GID=$(getent group docker | cut -d: -f3) docker compose --env-file .env.gateway -f docker-compose.server.yml up -d
curl -s http://127.0.0.1:3161/healthz
```
Hoàn tác: `docker compose -f docker-compose.server.yml down` (giữ volume dữ liệu).

## 5. nginx + Let's Encrypt (cần sudo)

Sudo tạm cho đúng các lệnh dưới đây nằm ở `/etc/sudoers.d/claude-wa-mcp` (nội dung và lệnh cài: `deploy/sudoers-claude-wa-mcp`,
anh Lợi cài bằng mật khẩu sudo); xóa sau khi xong.

```bash
# 5a. Bản HTTP để lấy chứng chỉ
sudo install -m 644 ~/wa-mcp/deploy/nginx-wa-mcp-http.conf /etc/nginx/sites-available/whatsapp-mcp.dev.pebsteel.com.conf
sudo ln -sfn /etc/nginx/sites-available/whatsapp-mcp.dev.pebsteel.com.conf /etc/nginx/sites-enabled/whatsapp-mcp.dev.pebsteel.com.conf
sudo nginx -t && sudo systemctl reload nginx
# 5b. Chứng chỉ (tài khoản Let's Encrypt đã có sẵn trên máy; certbot.timer tự gia hạn)
sudo certbot certonly --webroot -w /var/www/certbot -d whatsapp-mcp.dev.pebsteel.com --non-interactive
# 5c. Bản HTTPS đầy đủ
sudo install -m 644 ~/wa-mcp/deploy/nginx-wa-mcp.conf /etc/nginx/sites-available/whatsapp-mcp.dev.pebsteel.com.conf
sudo nginx -t && sudo systemctl reload nginx
```
Hoàn tác: xóa link trong `sites-enabled`, `nginx -t`, `reload`.

## 6. Kiểm tra

- `https://whatsapp-mcp.dev.pebsteel.com/healthz` trả 200, chứng chỉ hợp lệ, có header HSTS.
- Từ IP không phải văn phòng: trang web trả 403; `/mcp` trả 401 (không giới hạn IP, cần token).
- Từ văn phòng: trang đăng nhập Google.
- OAuth (ChatGPT web): `/.well-known/oauth-protected-resource/mcp-oauth` trả 200 có `authorization_servers`;
  `/.well-known/oauth-protected-resource/mcp` KHÔNG có `authorization_servers`; `/.well-known/oauth-authorization-server`
  ở gốc trả 404 (để Claude Desktop vẫn nhận `/mcp` là API key).

## Kết nối OAuth (ChatGPT web)

- Hai địa chỉ: `/mcp` (token tự tạo) và `/mcp-oauth` (token cấp qua OAuth). Mỗi loại token chỉ dùng ở địa chỉ của nó.
- Công khai (không giới hạn IP): `/mcp-oauth`, `/oauth/token`, `/oauth/register`, các `/.well-known`. Trang cấp quyền
  `/oauth/authorize` và trang đồng ý: chỉ IP văn phòng + đăng nhập Google.
- Ứng dụng được phép: `OAUTH_ALLOWED_HOSTS` trong `.env.gateway` (mặc định chatgpt.com, openai.com, claude.ai, claude.com).
- Bật / tắt: Quản trị › Hệ thống & Email › Kết nối OAuth. Tắt là mọi token OAuth thôi dùng được ngay; `/mcp` không ảnh hưởng.
- Nhật ký: Quản trị › Nhật ký › OAuth (liên kết, từ chối, thu hồi, chặn ứng dụng lạ).
- nginx: `location ~ ^/mcp(-oauth)?$` không đệm, chờ 15 phút như `/mcp` (deploy/nginx-wa-mcp.conf).

## Cập nhật phiên bản

Bước 1 và 2, rồi `docker compose ... up -d` (tạo lại gateway + provisioner). Container của từng người lên bản mới khi
admin bấm **Khởi động lại** trên trang Quản trị (tạo lại từ image hiện tại, giữ dữ liệu và khóa ký). Trang Quản trị hiện
mã commit của từng container (cột Phiên bản) và báo "bản cũ" cho container chưa khởi động lại; mục Hệ thống hiện bản gateway.

## Sự cố

- **Khóa nhầm hết IP văn phòng:** trang Quản trị không cho xóa IP cuối cùng hay dải chứa IP admin đang dùng, nên chỉ xảy ra
  khi IP văn phòng đổi. Khi đó: dừng gateway, xóa bảng `office_ips` trong `gateway.db` (volume `wa-mcp-gateway-data`),
  sửa `OFFICE_IPS` trong `.env.gateway`, chạy lại gateway: danh sách được nạp lại từ `OFFICE_IPS`.
- **Quản trị bằng dòng lệnh:** `docker exec wa-gateway pnpm gateway:admin list | add-user <email> [--admin] | remove-user <email> [--delete-data]`.
- **Log:** `docker logs wa-gateway`, `docker logs wamcp-provisioner`, `docker logs wamcp-u<số>`.
