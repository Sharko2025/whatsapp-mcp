import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { downloadWithReupload, needsReupload, withParticipantInKey } from "./media-reupload.js";

const boom = (statusCode: number) => Object.assign(new Error(`Failed to fetch stream (${statusCode})`), { output: { statusCode } });

describe("tải media, link hết hạn thì xin điện thoại gửi lại", () => {
  it("link còn sống: tải luôn, không làm phiền điện thoại", async () => {
    let asked = 0;
    const r = await downloadWithReupload({ message: "m", download: async () => "ok", reupload: async (m) => (asked++, m), pacer: { lastAt: 0 }, minIntervalMs: 8000 });
    assert.equal(r, "ok");
    assert.equal(asked, 0);
  });

  it("máy chủ trả 403 (link hết hạn - Baileys không tự xin lại): xin điện thoại rồi tải bằng link mới", async () => {
    const seen: string[] = [];
    const r = await downloadWithReupload({
      message: "old-link",
      download: async (m) => {
        seen.push(m);
        if (m === "old-link") throw boom(403);
        return "file";
      },
      reupload: async () => "new-link",
      pacer: { lastAt: 0 },
      minIntervalMs: 8000,
      now: () => 100_000,
    });
    assert.equal(r, "file");
    assert.deepEqual(seen, ["old-link", "new-link"]);
  });

  it("giãn nhịp: lần xin thứ hai chờ đủ khoảng cách", async () => {
    const waits: number[] = [];
    let t = 100_000;
    const pacer = { lastAt: 0 };
    const run = () =>
      downloadWithReupload({
        message: "old",
        download: async (m) => {
          if (m === "old") throw boom(410);
          return "ok";
        },
        reupload: async () => "new",
        pacer,
        minIntervalMs: 8000,
        now: () => t,
        sleep: async (ms) => {
          waits.push(ms);
          t += ms;
        },
      });
    await run();
    t += 3000;
    await run();
    assert.deepEqual(waits, [5000]);
  });

  it("lỗi khác (mạng, giải mã, 400) ném lại luôn, không xin điện thoại; điện thoại báo không còn file thì lỗi tới nơi gọi", async () => {
    let asked = 0;
    await assert.rejects(downloadWithReupload({ message: 1, download: async () => Promise.reject(new Error("ECONNRESET")), reupload: async (m) => (asked++, m), pacer: { lastAt: 0 }, minIntervalMs: 0 }), /ECONNRESET/);
    assert.equal(asked, 0);
    assert.equal(needsReupload(boom(400)), false);
    await assert.rejects(
      downloadWithReupload({ message: 1, download: async () => Promise.reject(boom(403)), reupload: async () => Promise.reject(boom(404)), pacer: { lastAt: 0 }, minIntervalMs: 0 }),
      (e: unknown) => (e as { output: { statusCode: number } }).output.statusCode === 404,
    );
  });

  it("tin nhóm từ đợt lịch sử: yêu cầu gửi lại kèm người gửi lấy từ participant ngoài key; 1-1 và tin đã có giữ nguyên", () => {
    const hist = { key: { remoteJid: "1203@g.us", fromMe: false, id: "A" }, participant: "111@lid" };
    assert.deepEqual(withParticipantInKey(hist).key, { remoteJid: "1203@g.us", fromMe: false, id: "A", participant: "111@lid" });
    assert.equal((hist.key as { participant?: string }).participant, undefined, "không sửa tin gốc");
    const live = { key: { remoteJid: "1203@g.us", id: "B", participant: "84901@s.whatsapp.net" }, participant: "x@lid" };
    assert.equal(withParticipantInKey(live), live);
    const direct = { key: { remoteJid: "84901@s.whatsapp.net", id: "C" } };
    assert.equal(withParticipantInKey(direct), direct);
  });

  it("ghi từng bước (mã lỗi) để biết file hỏng ở đâu", async () => {
    const steps: string[] = [];
    await assert.rejects(
      downloadWithReupload({
        message: "old",
        download: async () => Promise.reject(boom(403)),
        reupload: async () => "new",
        pacer: { lastAt: 0 },
        minIntervalMs: 0,
        trace: (step, o) => steps.push(`${step}:${o.ok ? "ok" : o.status}`),
      }),
    );
    assert.deepEqual(steps, ["first_download:403", "reupload:ok", "second_download:403"]);
  });
});

