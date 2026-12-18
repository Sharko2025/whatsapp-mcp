import type { DatabaseSync } from "node:sqlite";
import { getMeta } from "./thread-directory-store.js";

type Row = Record<string, string | number | null>;
const rows = (db: DatabaseSync, sql: string) => db.prepare(sql).all() as Row[];
const one = (db: DatabaseSync, sql: string) => (db.prepare(sql).get() ?? {}) as Row;
const table = (head: string[], body: Row[], keys: string[]) =>
  [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...body.map((r) => `| ${keys.map((k) => String(r[k] ?? "")).join(" | ")} |`)].join("\n");

/**
 * Báo cáo P1 (chạy thử với số phụ): trả lời các câu hỏi của kế hoạch bằng số liệu trong kho - lịch sử điện thoại gửi
 * bao nhiêu, xa tới đâu, mất bao lâu; media tải được bao nhiêu, bao nhiêu đã hết hạn; LID gặp bao nhiêu; kết nối rớt
 * mấy lần; cài đặt thông báo đã xem. Chỉ số đếm và thời điểm, KHÔNG có nội dung tin hay tên người.
 */
export function liveSpikeReport(db: DatabaseSync): string {
  const out: string[] = [];
  const meta = (k: string) => getMeta(db, k) ?? "(chưa có)";
  out.push("## Tổng quan");
  const totals = one(db, "SELECT COUNT(*) AS messages, COUNT(DISTINCT thread_id) AS threads, MIN(sent_at) AS first, MAX(sent_at) AS last FROM messages");
  out.push(`- Tin: ${totals.messages}, hội thoại: ${totals.threads}, từ ${totals.first ?? "-"} tới ${totals.last ?? "-"}`);
  out.push(`- Thông báo đã xem (read receipts) của số này: ${meta("wa_read_receipts")}`);

  out.push("\n## Theo nguồn (lịch sử từ điện thoại so với tin mới)");
  out.push(table(["nguồn", "tin", "hội thoại", "tin sớm nhất", "tin muộn nhất", "nhận đầu tiên", "nhận cuối cùng"],
    rows(db, "SELECT source, COUNT(*) AS n, COUNT(DISTINCT thread_id) AS t, MIN(sent_at) AS a, MAX(sent_at) AS b, MIN(received_at) AS r1, MAX(received_at) AS r2 FROM messages GROUP BY source ORDER BY n DESC"),
    ["source", "n", "t", "a", "b", "r1", "r2"]));

  out.push("\n## Theo loại tin");
  out.push(table(["loại", "tin"], rows(db, "SELECT msg_type, COUNT(*) AS n FROM messages GROUP BY msg_type ORDER BY n DESC"), ["msg_type", "n"]));

  out.push("\n## File đính kèm (tải + giải mã ngay)");
  out.push(table(["loại", "trạng thái", "file", "MB"],
    rows(db, "SELECT kind, status, COUNT(*) AS n, ROUND(COALESCE(SUM(size_bytes), 0) / 1048576.0, 1) AS mb FROM attachments GROUP BY kind, status ORDER BY kind, status"),
    ["kind", "status", "n", "mb"]));
  out.push("\nĐã hết hạn theo tuổi tin (ngày từ lúc gửi tới lúc kho thử tải):");
  out.push(table(["tuổi tin", "hết hạn", "tải được"],
    rows(db, `SELECT CASE WHEN d < 1 THEN '< 1 ngày' WHEN d < 7 THEN '1-7 ngày' WHEN d < 30 THEN '7-30 ngày' WHEN d < 90 THEN '30-90 ngày' ELSE '>= 90 ngày' END AS age,
                SUM(status = 'expired') AS expired, SUM(status = 'done') AS done
              FROM (SELECT a.status, julianday(m.received_at) - julianday(m.sent_at) AS d FROM attachments a JOIN messages m ON m.msg_id = a.msg_id)
              GROUP BY age ORDER BY MIN(d)`),
    ["age", "expired", "done"]));

  out.push("\n## Danh bạ, nhóm, LID");
  const dir = one(db, `SELECT (SELECT COUNT(*) FROM contacts) AS contacts, (SELECT COUNT(*) FROM contacts WHERE alias IS NOT NULL) AS in_book,
    (SELECT COUNT(*) FROM threads WHERE thread_type = 'group') AS groups, (SELECT COUNT(*) FROM group_members) AS members,
    (SELECT COUNT(*) FROM wa_lid_map) AS lids, (SELECT COUNT(*) FROM messages WHERE thread_id LIKE '%@lid' OR sender_id LIKE '%@lid') AS lid_msgs`);
  out.push(`- Liên hệ: ${dir.contacts} (có tên trong danh bạ điện thoại: ${dir.in_book})`);
  out.push(`- Nhóm: ${dir.groups}, thành viên đã biết: ${dir.members}`);
  out.push(`- LID đã biết số thật: ${dir.lids}; tin vẫn còn mang LID (chưa biết số): ${dir.lid_msgs}`);

  out.push("\n## Đợt lịch sử");
  out.push(table(["bắt đầu", "xong", "đợt", "tin", "kết quả"], rows(db, "SELECT started_at, finished_at, pages, items, outcome FROM backfill_runs ORDER BY started_at"), ["started_at", "finished_at", "pages", "items", "outcome"]));

  out.push("\n## Kết nối");
  out.push(table(["sự kiện", "mã", "lần", "gần nhất"], rows(db, "SELECT kind, code, COUNT(*) AS n, MAX(at) AS last FROM connection_events GROUP BY kind, code ORDER BY n DESC"), ["kind", "code", "n", "last"]));
  return `${out.join("\n")}\n`;
}
