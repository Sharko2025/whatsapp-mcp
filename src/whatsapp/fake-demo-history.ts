import type { FakeWhatsApp } from "./fake-whatsapp.js";

const LAN = "84901110001@s.whatsapp.net";
const MINH = "84901110002@s.whatsapp.net";
const GROUP = "120363000000000099@g.us";

/**
 * Lịch sử mẫu WhatsApp GIẢ gửi mỗi lần nối (WHATSAPP_FAKE=true): số vừa liên kết trên dashboard có ngay vài hội thoại để
 * thử gửi, thả cảm xúc, khóa khẩn cấp (test L4, demo). Mã tin cố định nên nối lại nhiều lần không sinh tin trùng.
 */
export function sendFakeDemoHistory(conn: FakeWhatsApp): void {
  conn.groups.set(GROUP, {
    id: GROUP,
    subject: "Nhóm Thử Nghiệm",
    participants: [{ id: conn.selfJid }, { id: LAN }, { id: MINH }],
    size: 3,
  });
  const base = Math.floor(Date.now() / 1000) - 3600;
  const msg = (id: string, from: string, text: string, minute: number, o: { group?: string; fromMe?: boolean; pushName?: string } = {}) =>
    conn.buildIncoming({ id, from, group: o.group, fromMe: o.fromMe, pushName: o.pushName, timestamp: base + minute * 60, message: { conversation: text } });
  conn.sendHistory(
    [
      msg("DEMO0001", LAN, "Chào bạn, mai họp lúc 9h nhé", 1, { pushName: "Lan" }),
      msg("DEMO0002", LAN, "Ok, mình sẽ tới đúng giờ", 2, { fromMe: true }),
      msg("DEMO0003", LAN, "Nhớ mang *báo giá* theo nha", 3, { pushName: "Lan" }),
      msg("DEMO0004", MINH, "Cuối tuần đi cà phê không?", 10, { pushName: "Minh" }),
      msg("DEMO0005", LAN, "Mọi người xem file mình gửi nhé", 20, { group: GROUP, pushName: "Lan" }),
      msg("DEMO0006", MINH, "Đã xem, ổn rồi", 21, { group: GROUP, pushName: "Minh" }),
    ],
    {
      contacts: [{ id: LAN, name: "Lan (danh bạ)", notify: "Lan" }, { id: MINH, name: "Minh (danh bạ)", notify: "Minh" }],
      chats: [{ id: GROUP, name: "Nhóm Thử Nghiệm" }, { id: LAN }],
    },
  );
}
