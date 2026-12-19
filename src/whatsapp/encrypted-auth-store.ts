import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * Khóa đăng nhập WhatsApp (khóa Signal của thiết bị liên kết = toàn quyền đọc / gửi tin của tài khoản): lưu trong một
 * file SQLite riêng của số, MỖI giá trị mã hóa AES-256-GCM bằng CREDENTIALS_ENCRYPTION_KEY (như cookie đăng nhập trong
 * zalo-mcp). Dòng: [iv 12 byte][authTag 16 byte][ciphertext]. SQLite cho ghi nguyên tử: chết giữa chừng không để khóa
 * hỏng nửa vời (Baileys ghi khóa liên tục trong lúc chạy).
 *
 * Kho này không hiểu nội dung: lưu chuỗi JSON (đã qua BufferJSON của Baileys) theo (loại, id). `creds` lưu ở loại
 * "creds", id "creds".
 */
const IV_BYTES = 12;
const TAG_BYTES = 16;

export class EncryptedAuthStore {
  private readonly db: DatabaseSync;
  private readonly key: Buffer;

  constructor(file: string, keyHex: string) {
    if (!/^[0-9a-f]{64}$/i.test(keyHex)) throw new Error("CREDENTIALS_ENCRYPTION_KEY phải là 64 ký tự hex (32 byte)");
    this.key = Buffer.from(keyHex, "hex");
    if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    if (file !== ":memory:") {
      fs.chmodSync(file, 0o600);
      this.db.exec("PRAGMA journal_mode = WAL");
    }
    this.db.exec("PRAGMA busy_timeout = 10000");
    this.db.exec("CREATE TABLE IF NOT EXISTS auth (type TEXT NOT NULL, id TEXT NOT NULL, value BLOB NOT NULL, PRIMARY KEY (type, id))");
  }

  get(type: string, id: string): string | null {
    const row = this.db.prepare("SELECT value FROM auth WHERE type = ? AND id = ?").get(type, id) as { value: Uint8Array } | undefined;
    return row ? this.decrypt(row.value, type, id) : null;
  }

  getMany(type: string, ids: readonly string[]): Map<string, string> {
    const out = new Map<string, string>();
    const stmt = this.db.prepare("SELECT value FROM auth WHERE type = ? AND id = ?");
    for (const id of ids) {
      const row = stmt.get(type, id) as { value: Uint8Array } | undefined;
      if (row) out.set(id, this.decrypt(row.value, type, id));
    }
    return out;
  }

  /** Ghi / xóa nhiều giá trị trong MỘT giao dịch; `null` = xóa */
  setMany(entries: ReadonlyArray<{ type: string; id: string; value: string | null }>): void {
    if (entries.length === 0) return;
    const put = this.db.prepare("INSERT INTO auth (type, id, value) VALUES (?, ?, ?) ON CONFLICT (type, id) DO UPDATE SET value = excluded.value");
    const del = this.db.prepare("DELETE FROM auth WHERE type = ? AND id = ?");
    this.db.exec("BEGIN IMMEDIATE");
    try {
      for (const e of entries) {
        if (e.value === null) del.run(e.type, e.id);
        else put.run(e.type, e.id, this.encrypt(e.value, e.type, e.id));
      }
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  listIds(type: string): string[] {
    return (this.db.prepare("SELECT id FROM auth WHERE type = ?").all(type) as Array<{ id: string }>).map((r) => r.id);
  }

  /** Đã từng liên kết xong (có creds) */
  hasCreds(): boolean {
    return this.db.prepare("SELECT 1 FROM auth WHERE type = 'creds' AND id = 'creds'").get() !== undefined;
  }

  clear(): void {
    this.db.exec("DELETE FROM auth");
  }

  close(): void {
    this.db.close();
  }

  // Loại + id làm dữ liệu xác thực kèm (AAD): không ai tráo được giá trị của khóa này sang chỗ khóa khác
  private encrypt(plain: string, type: string, id: string): Uint8Array {
    const iv = crypto.randomBytes(IV_BYTES);
    const cipher = crypto.createCipheriv("aes-256-gcm", this.key, iv);
    cipher.setAAD(Buffer.from(`${type}\u0000${id}`, "utf-8"));
    const body = Buffer.concat([cipher.update(plain, "utf-8"), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]);
  }

  private decrypt(payload: Uint8Array, type: string, id: string): string {
    const buf = Buffer.from(payload);
    const decipher = crypto.createDecipheriv("aes-256-gcm", this.key, buf.subarray(0, IV_BYTES));
    decipher.setAAD(Buffer.from(`${type}\u0000${id}`, "utf-8"));
    decipher.setAuthTag(buf.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    try {
      return Buffer.concat([decipher.update(buf.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf-8");
    } catch {
      throw new Error("Không giải mã được khóa WhatsApp: CREDENTIALS_ENCRYPTION_KEY khác khóa lúc liên kết, hoặc file hỏng. Liên kết lại thiết bị.");
    }
  }
}

/** File khóa có creds (đã liên kết xong) - không mở DB khi file chưa có */
export function hasLinkedAuth(file: string, keyHex: string): boolean {
  if (!fs.existsSync(file)) return false;
  const store = new EncryptedAuthStore(file, keyHex);
  try {
    return store.hasCreds();
  } finally {
    store.close();
  }
}

/** Xóa hẳn file khóa (đăng xuất / hủy liên kết) */
export function removeAuthFile(file: string): void {
  for (const f of [file, `${file}-wal`, `${file}-shm`]) fs.rmSync(f, { force: true });
}
