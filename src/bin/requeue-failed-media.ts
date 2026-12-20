// Đưa lại vào hàng đợi các file media đã hỏng ở bước tải (dùng sau khi sửa cách tải, vd tự xin điện thoại gửi lại file cũ).
// Chạy cho số đang dùng trên dashboard. Cách dùng: pnpm media:requeue-failed   (daemon đang chạy thì tự tải tiếp)
import { activeAccountForCli } from "../accounts/active-account-for-cli.js";
import { getEnv } from "../config/env.js";
import { requeueFailedDownloads } from "../storage/attachment-queue-store.js";
import { openArchiveDatabase } from "../storage/open-archive-database.js";

const env = getEnv();
const { paths } = activeAccountForCli(env);
const db = openArchiveDatabase(paths.databaseFile);
const n = requeueFailedDownloads(db);
db.close();
console.log(`Đưa lại ${n} file vào hàng đợi tải.`);
