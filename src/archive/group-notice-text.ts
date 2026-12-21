import { interpolateParts } from "../shared/i18n/interpolate.js";
import type { Lang } from "../shared/i18n/lang.js";
import { archiveDisplayT, BACKEND_TEXT_LANG } from "../i18n/server-text.js";
import type { GroupNotice } from "./message-extras.js";

/**
 * Câu thông báo nhóm như app WhatsApp (tiếng Anh / tiếng Việt), dựng LẠI lúc đọc theo danh bạ hiện tại (lúc nhận có thể
 * chưa biết tên). `bold`: các đoạn tên in đậm. Người là mình thì "You" / "Bạn". Mẫu câu: namespace archiveDisplay.
 */
export type NoticeNames = { selfUid: string | null; nameOf: (uid: string) => string | null };
export type NoticeText = { text: string; bold: Array<{ start: number; end: number }>; people: string[] };

const MAX_LISTED = 3;

type Part = string | { name: string };

export function groupNoticeText(n: GroupNotice, names: NoticeNames, lang: Lang = BACKEND_TEXT_LANG): NoticeText {
  const t = archiveDisplayT(lang);
  const who = (uid: string | null): { name: string } => {
    if (!uid) return { name: t.t("someone") };
    if (names.selfUid && uid === names.selfUid) return { name: t.t("you") };
    return { name: names.nameOf(uid)?.trim() || `+${uid.split("@")[0]!.split(":")[0]}` };
  };
  const list = (ids: string[]): Part[] => {
    const shown = ids.slice(0, MAX_LISTED).map(who);
    const more = ids.length - shown.length;
    const out: Part[] = [];
    shown.forEach((s, i) => {
      if (i > 0) out.push(i === shown.length - 1 && more === 0 ? t.t("listAnd") : t.t("listComma"));
      out.push(s);
    });
    if (more > 0) out.push(t.tp("listMore", more));
    return out;
  };
  const actor = who(n.actorId);
  const targets = n.targetIds;
  const leaving = () => list(targets.length ? targets : n.actorId ? [n.actorId] : []);
  const quoted = (v: string | null | undefined) => ({ name: `"${v ?? ""}"` });
  /** Mẫu câu → các đoạn: {actor} / {name} là một tên in đậm, {targets} là danh sách tên, {value} là chữ thường */
  const fill = (key: Parameters<typeof t.raw>[0], vars: Record<string, Part | Part[]>): Part[] =>
    interpolateParts<Part | Part[]>(t.raw(key), vars).flat();
  let parts: Part[];
  switch (n.kind) {
    case "created":
      parts = n.value ? fill("noticeCreatedNamed", { actor, name: quoted(n.value) }) : fill("noticeCreated", { actor });
      break;
    case "added":
      parts =
        n.actorId && targets.length === 1 && targets[0] === n.actorId
          ? fill("noticeJoined", { actor })
          : fill("noticeAdded", { actor, targets: list(targets) });
      break;
    case "removed":
      parts = fill("noticeRemoved", { actor, targets: list(targets) });
      break;
    case "left":
      parts = fill("noticeLeft", { targets: leaving() });
      break;
    case "joined":
      parts = fill("noticeJoinedByLink", { targets: leaving() });
      break;
    case "promoted":
      parts = fill(targets.length > 1 ? "noticePromotedMany" : "noticePromotedOne", { targets: list(targets) });
      break;
    case "demoted":
      parts = fill(targets.length > 1 ? "noticeDemotedMany" : "noticeDemotedOne", { targets: list(targets) });
      break;
    case "subject":
      parts = fill("noticeSubject", { actor, name: quoted(n.value) });
      break;
    case "description":
      parts = fill("noticeDescription", { actor });
      break;
    case "icon":
      parts = fill("noticeIcon", { actor });
      break;
    case "settings":
      parts = n.value ? fill("noticeSettingsValue", { actor, value: n.value }) : fill("noticeSettings", { actor });
      break;
    default:
      parts = [n.value ?? t.t("noticeGeneric")];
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
