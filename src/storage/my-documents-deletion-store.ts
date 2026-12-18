import type { DatabaseSync } from "node:sqlite";
import { getMeta } from "./thread-directory-store.js";

/**
 * Hội thoại "nhắn cho chính mình" của WhatsApp (mã = số điện thoại của mình) - tương đương "My Documents" của Zalo
 * trong zalo-mcp. Người dùng chốt (zalo-mcp, 03/11/2026): tin xóa ở đây ("xóa ở phía tôi") thì kho xóa hẳn, không
 * giữ - khác các hội thoại khác, nơi kho vẫn giữ tin đã xóa. Việc xóa + ghi nhớ mã tin nằm ở `deleted-message-store.ts`.
 */
export const MY_DOCUMENTS_META_KEY = "my_documents_thread_id";

/** Mã hội thoại với chính mình: lưu lúc đăng nhập; chưa có thì là mã của mình */
export function myDocumentsThreadId(db: DatabaseSync): string | null {
  return getMeta(db, MY_DOCUMENTS_META_KEY) ?? getMeta(db, "self_uid");
}
