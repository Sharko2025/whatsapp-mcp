// P1: số liệu chạy thử trên số đang dùng (lịch sử, media hết hạn, LID, kết nối) - chỉ số đếm, không có nội dung tin.
// Cách dùng: pnpm live:report   (chạy được khi daemon đang chạy: chỉ đọc)
import { activeAccountForCli } from "../accounts/active-account-for-cli.js";
import { getEnv } from "../config/env.js";
import { openArchiveDatabase } from "../storage/open-archive-database.js";
import { liveSpikeReport } from "../storage/live-spike-report.js";

const { id, paths } = activeAccountForCli(getEnv());
const db = openArchiveDatabase(paths.databaseFile);
console.log(`# Báo cáo chạy thử - số ${id.slice(0, 4)}…${id.slice(-2)} - ${new Date().toISOString()}\n`);
console.log(liveSpikeReport(db));
db.close();
