import type { GroupNotice } from "./message-extras.js";

/**
 * Câu thông báo nhóm như app WhatsApp tiếng Việt, dựng LẠI lúc đọc theo danh bạ hiện tại (lúc nhận có thể chưa biết
 * tên). `bold`: các đoạn tên in đậm. Người là mình thì "Bạn".
 */
export type NoticeNames = { selfUid: string | null; nameOf: (uid: string) => string | null };
export type NoticeText = { text: string; bold: Array<{ start: number; end: number }>; people: string[] };

const MAX_LISTED = 3;

export function groupNoticeText(n: GroupNotice, names: NoticeNames): NoticeText {
  const parts: Array<string | { name: string }> = [];
  const who = (uid: string | null): { name: string } => {
    if (!uid) return { name: "Ai đó" };
    if (names.selfUid && uid === names.selfUid) return { name: "Bạn" };
    return { name: names.nameOf(uid)?.trim() || `+${uid.split("@")[0]!.split(":")[0]}` };
  };
  const list = (ids: string[]) => {
    const shown = ids.slice(0, MAX_LISTED).map(who);
    const more = ids.length - shown.length;
    const out: Array<string | { name: string }> = [];
    shown.forEach((s, i) => {
      if (i > 0) out.push(i === shown.length - 1 && more === 0 ? " và " : ", ");
      out.push(s);
    });
    if (more > 0) out.push(` và ${more} người khác`);
    return out;
  };
  const actor = who(n.actorId);
  const targets = n.targetIds;
  switch (n.kind) {
    case "created":
      parts.push(actor, " đã tạo nhóm", ...(n.value ? [" ", { name: `"${n.value}"` }] : []));
      break;
    case "added":
      if (n.actorId && targets.length === 1 && targets[0] === n.actorId) parts.push(actor, " đã tham gia");
      else parts.push(actor, " đã thêm ", ...list(targets));
      break;
    case "removed":
      parts.push(actor, " đã xóa ", ...list(targets));
      break;
    case "left":
      parts.push(...list(targets.length ? targets : n.actorId ? [n.actorId] : []), " đã rời nhóm");
      break;
    case "joined":
      parts.push(...list(targets.length ? targets : n.actorId ? [n.actorId] : []), " đã tham gia bằng liên kết mời");
      break;
    case "promoted":
      parts.push(...list(targets), " giờ là quản trị viên");
      break;
    case "demoted":
      parts.push(...list(targets), " không còn là quản trị viên");
      break;
    case "subject":
      parts.push(actor, " đã đổi tên nhóm thành ", { name: `"${n.value ?? ""}"` });
      break;
    case "description":
      parts.push(actor, " đã đổi mô tả nhóm");
      break;
    case "icon":
      parts.push(actor, " đã đổi ảnh nhóm");
      break;
    case "settings":
      parts.push(actor, ` đã đổi cài đặt nhóm${n.value ? `: ${n.value}` : ""}`);
      break;
    default:
      parts.push(n.value ?? "Thông báo nhóm");
  }
  let text = "";
  const bold: NoticeText["bold"] = [];
  for (const p of parts) {
    if (typeof p === "string") text += p;
    else {
      bold.push({ start: text.length, end: text.length + p.name.length });
      text += p.name;
    }
  }
  const people = [...new Set([...(n.actorId ? [n.actorId] : []), ...targets])];
  return { text, bold, people };
}
