import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { loadOrImportAccountRegistry } from "./load-or-import-account-registry.js";
import {
  accountRegistryFile,
  readAccountRegistry,
  setActiveAccountId,
  upsertAccountByUid,
  type AccountRegistry,
} from "./account-registry.js";

const tmpDataDir = () => fs.mkdtempSync(path.join(os.tmpdir(), "zam-accounts-"));
const NOW = "2026-10-29T05:00:00.000Z";

describe("danh sách nick", () => {
  it("liên kết số đã có (cùng số) thì dùng lại số cũ, số lạ thì thêm với id = số", () => {
    let reg: AccountRegistry = {
      activeAccountId: "nick-phu",
      accounts: [{ id: "nick-phu", uid: "111", displayName: "Phụ", avatarUrl: null, addedAt: NOW, lastActiveAt: null, readOnly: false }],
    };
    const again = upsertAccountByUid(reg, "111", NOW);
    assert.equal(again.account.id, "nick-phu");
    assert.equal(again.isNew, false);

    const fresh = upsertAccountByUid(reg, "222", NOW);
    assert.equal(fresh.account.id, "222");
    assert.equal(fresh.isNew, true);
    assert.equal(fresh.account.readOnly, true, "nick mới mặc định chỉ đọc");
    assert.equal(again.account.readOnly, false, "nick đã có giữ nguyên");
    reg = setActiveAccountId(fresh.registry, "222");
    assert.equal(reg.activeAccountId, "222");
    assert.equal(reg.accounts.length, 2);
    assert.throws(() => upsertAccountByUid(reg, "../x", NOW), /không hợp lệ/);
    assert.throws(() => setActiveAccountId(reg, "khong-co"), /No WhatsApp account khong-co/);
  });

  it("file bị sửa tay: bỏ id lạ (trỏ ra ngoài thư mục), id trùng, nick đang dùng không tồn tại", () => {
    const dir = tmpDataDir();
    fs.writeFileSync(
      accountRegistryFile(dir),
      JSON.stringify({
        activeAccountId: "../../etc",
        accounts: [
          { id: "../../etc", uid: "1" },
          { id: "ok-1", uid: "abc", displayName: " Tên " },
          { id: "ok-1", uid: "2" },
          { id: "ok-2", uid: "3", readOnly: "có" },
          { id: "ok-3", uid: "4", readOnly: true },
        ],
      }),
    );
    const reg = readAccountRegistry(dir)!;
    assert.deepEqual(
      reg.accounts.map((a) => [a.id, a.uid, a.displayName, a.readOnly]),
      // Thiếu cờ (nick có từ trước): như cũ, gửi được. Cờ sai kiểu: nghi ngờ thì chỉ đọc
      [
        ["ok-1", null, "Tên", false],
        ["ok-2", "3", null, true],
        ["ok-3", "4", null, true],
      ],
    );
    assert.equal(reg.activeAccountId, null);
  });

  it("máy mới tinh: danh sách rỗng, chưa có nick đang dùng", () => {
    const reg = loadOrImportAccountRegistry(tmpDataDir());
    assert.deepEqual(reg, { activeAccountId: null, accounts: [] });
  });
});
