/**
 * Mã WhatsApp (JID). Một người có thể tới dưới HAI dạng: số điện thoại `84901234567@s.whatsapp.net` hoặc mã ẩn danh
 * `123456789012345@lid` (WhatsApp dùng LID ngày càng nhiều, nhất là trong nhóm). Kho dùng dạng số điện thoại khi biết
 * (để một người là một hội thoại), LID khi chưa biết số. Mã thiết bị (`:12`) luôn bỏ.
 */
export const isGroupJid = (jid: string) => jid.endsWith("@g.us");
export const isLidJid = (jid: string) => jid.endsWith("@lid");
export const isPnJid = (jid: string) => jid.endsWith("@s.whatsapp.net");
/** Không phải hội thoại: trạng thái (status@broadcast), danh sách phát, kênh (newsletter) */
export const isIgnoredJid = (jid: string) => jid === "status@broadcast" || jid.endsWith("@broadcast") || jid.endsWith("@newsletter");

/** Bỏ mã thiết bị: "84901234567:12@s.whatsapp.net" -> "84901234567@s.whatsapp.net"; "@c.us" -> "@s.whatsapp.net" */
export function bareJid(jid: string): string {
  const at = jid.indexOf("@");
  if (at < 0) return jid;
  const user = jid.slice(0, at).split(":")[0]!;
  const server = jid.slice(at + 1);
  return `${user}@${server === "c.us" ? "s.whatsapp.net" : server}`;
}

/** Phần trước @ (số điện thoại / số LID) */
export const jidUser = (jid: string) => bareJid(jid).split("@")[0]!;

/** "+84 90-123 4567" -> "84901234567@s.whatsapp.net"; null nếu không giống số điện thoại */
export function phoneToJid(phone: string): string | null {
  const digits = phone.replace(/[^\d]/g, "");
  return digits.length >= 7 && digits.length <= 15 ? `${digits}@s.whatsapp.net` : null;
}

/** Đổi một mã về dạng kho dùng: bỏ thiết bị, LID có số đã biết thì về số */
export type JidResolver = (jid: string) => string;

export function makeJidResolver(pnForLid: (lid: string) => string | null): JidResolver {
  return (jid) => {
    const bare = bareJid(jid);
    if (!isLidJid(bare)) return bare;
    const pn = pnForLid(bare);
    return pn ? bareJid(pn) : bare;
  };
}
