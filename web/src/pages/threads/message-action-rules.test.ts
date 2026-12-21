import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ArchivedMessage } from "../../archive-api-types";
import { canForward, canReact, canReply, copyTextOf, forwardPlan, MENU_W, menuPosition, notForwardableHint } from "./message-action-rules";

const msg = (o: Partial<ArchivedMessage>): ArchivedMessage => ({
  id: 1,
  msgId: "m1",
  threadId: "u-lan",
  threadType: "user",
  senderId: "u-lan",
  senderName: "Lan",
  senderAvatarUrl: null,
  isSelf: false,
  msgType: "text",
  text: "nhớ nộp bài nhé",
  quoteMsgId: null,
  sentAt: "2026-11-09T03:00:00.000Z",
  recalledAt: null,
  source: "live",
  textStyles: [],
  call: null,
  album: null,
  link: null, contactCard: null, quote: null, video: null, noticeAvatars: [], noticePeople: 0,
  reactions: [],
  attachments: [],
  ...o,
});
const PHOTO: ArchivedMessage["attachments"][number] = {
  id: 7, kind: "photo", status: "done", fileName: null, sizeBytes: 10, url: "/api/media/7", mime: "image/jpeg", renewState: null,
};
const LINK = { url: "https://a.vn/x", text: "xem https://a.vn/x", textStyles: [], title: null, description: null, domain: "a.vn", thumbUrl: null, thumbAspect: null };

describe("thao tác trên tin (thanh nút khi rê chuột)", () => {
  it("chuyển tiếp mọi loại tin (WhatsApp chuyển nguyên tin) trừ đã xóa, thông báo, cuộc gọi, xem một lần, tin nhập từ máy; trả lời / thả cảm xúc tương tự", () => {
    assert.equal(canForward(msg({})), true);
    assert.equal(canForward(msg({ msgType: "text", text: "", link: LINK })), true);
    const photo = { msgType: "image", text: "", attachments: [{ ...PHOTO, status: "pending" as const, url: null }] };
    assert.equal(canForward(msg(photo)), true, "ảnh chưa tải về kho vẫn chuyển tiếp được (WhatsApp gửi lại nguyên tin)");
    assert.equal(canForward(msg({ msgType: "video", text: "", attachments: [{ ...PHOTO, kind: "video" }] })), true);
    for (const t of ["group_event", "system", "call", "view_once"]) assert.equal(canForward(msg({ msgType: t })), false, t);
    assert.equal(canForward(msg({ source: "import" })), false);
    assert.equal(canForward(msg({ recalledAt: "2026-11-09T04:00:00.000Z" })), false);
    assert.match(notForwardableHint([msg({ msgType: "call" })], "vi"), /cuộc gọi/);
    assert.match(notForwardableHint([msg({ msgType: "call" })], "en"), /calls/);
    assert.equal(canReply(msg({ msgType: "image", text: "" })), true);
    assert.equal(canReply(msg({ msgType: "group_event" })), false);
    assert.equal(canReply(msg({ recalledAt: "2026-11-09T04:00:00.000Z" })), false);
    assert.equal(canReact(msg({ msgId: "3EB0A1" })), true);
    assert.equal(canReact(msg({ source: "import" })), false);
    assert.equal(canReact(msg({ recalledAt: "2026-11-09T04:00:00.000Z" })), false);
  });

  it("Copy: chữ của tin (link: chữ người gửi gõ), album: các chú thích; không có chữ thì không copy được", () => {
    assert.equal(copyTextOf(msg({}), null), "nhớ nộp bài nhé");
    assert.equal(copyTextOf(msg({ link: LINK, text: "khác" }), null), "xem https://a.vn/x");
    assert.equal(copyTextOf(msg({ msgType: "image", text: "" }), null), null);
    const album = [msg({ id: 1, text: "ảnh 1" }), msg({ id: 2, text: "" }), msg({ id: 3, text: "ảnh 3" })];
    assert.equal(copyTextOf(album[0]!, album), "ảnh 1\nảnh 3");
  });

  it("menu Thêm: mép thẳng nút Thêm, mở lên khi phía dưới chật, luôn nằm trong cửa sổ", () => {
    const vp = { width: 1500, height: 800 };
    const btn = (left: number, top: number) => ({ left, right: left + 28, top, bottom: top + 28 });
    // Tin người khác ở cuối khung: mép trái theo nút, đáy menu ngay trên nút
    assert.deepEqual(menuPosition(btn(900, 700), false, vp), { left: 900, bottom: 800 - 700 + 6 });
    // Tin mình: mép phải theo nút; còn nhiều chỗ bên dưới thì mở xuống
    assert.deepEqual(menuPosition(btn(600, 100), true, vp), { left: 628 - MENU_W, top: 134 });
    // Sát mép phải cửa sổ thì dịch vào trong
    assert.equal(menuPosition(btn(1400, 100), false, vp).left, 1500 - MENU_W - 8);
  });
});

describe("chuyển tiếp nhiều tin", () => {
  it("chỉ giữ tin chuyển tiếp được, theo thứ tự thời gian; đếm tin bỏ qua và tổng số tin (tin x nơi)", () => {
    const later = msg({ id: 1, sentAt: "2026-11-09T05:00:00.000Z" });
    const earlier = msg({ id: 2, sentAt: "2026-11-09T04:00:00.000Z", text: "", link: LINK });
    const photo = msg({ id: 3, msgType: "group_event", text: "" });
    const recalled = msg({ id: 4, recalledAt: "2026-11-09T06:00:00.000Z" });
    const p = forwardPlan([later, photo, earlier, recalled], 3);
    assert.deepEqual(p.forwardable.map((m) => m.id), [2, 1]);
    assert.deepEqual([p.skipped, p.total, p.tooMany], [2, 6, false]);
  });

  it("vượt 50 tin một lần thì quá mức; 50 vừa đủ", () => {
    const many = Array.from({ length: 5 }, (_, i) => msg({ id: i + 1 }));
    assert.equal(forwardPlan(many, 10).tooMany, false);
    assert.equal(forwardPlan([...many, msg({ id: 9 })], 10).tooMany, true);
    assert.deepEqual(forwardPlan([msg({ msgType: "group_event", text: "" })], 5), { forwardable: [], skipped: 1, total: 0, tooMany: false });
  });
});
