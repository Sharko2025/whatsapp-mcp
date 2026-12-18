import type { DatabaseSync } from "node:sqlite";

/**
 * Hàng tra số điện thoại có dùng WhatsApp không (lookup_phones). MCP / dashboard xếp số; daemon tra TỪNG số với trần
 * ngày rất thấp (tra nhiều số là dấu hiệu bị khóa nick đã biết). Số tìm thấy KHÔNG tự thành người nhận được: cổng gửi
 * vẫn chỉ cho gửi tới hội thoại đã có / người trong danh bạ điện thoại.
 */
export type PhoneLookupRow = {
  phone: string;
  status: "pending" | "found" | "not_on_whatsapp" | "failed";
  userId: string | null;
  resultMessage: string | null;
  attempts: number;
  requestedAt: string;
  checkedAt: string | null;
};

/** "+84 90 123 4567" / "0901234567" (Việt Nam) -> "84901234567"; null nếu không giống số điện thoại */
export function normalizePhone(input: string, defaultCountry = "84"): string | null {
  let d = input.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = defaultCountry + d.slice(1);
  return /^\d{8,15}$/.test(d) ? d : null;
}

export function queuePhoneLookups(db: DatabaseSync, phones: readonly string[], nowIso: string): number {
  const stmt = db.prepare("INSERT INTO phone_lookups (phone, status, requested_at) VALUES (?, 'pending', ?) ON CONFLICT (phone) DO NOTHING");
  let n = 0;
  for (const p of phones) n += Number(stmt.run(p, nowIso).changes);
  return n;
}

export function cancelPendingPhoneLookups(db: DatabaseSync): number {
  return Number(db.prepare("DELETE FROM phone_lookups WHERE status = 'pending'").run().changes);
}

export function nextPendingPhoneLookup(db: DatabaseSync): string | null {
  return (db.prepare("SELECT phone FROM phone_lookups WHERE status = 'pending' ORDER BY requested_at, phone LIMIT 1").get() as { phone: string } | undefined)?.phone ?? null;
}

export function markLookupResult(db: DatabaseSync, phone: string, r: { status: "found" | "not_on_whatsapp" | "failed" | "pending"; userId?: string | null; message?: string | null }, nowIso: string): void {
  db.prepare(
    `UPDATE phone_lookups SET status = ?, user_id = ?, result_message = ?, attempts = attempts + 1, last_attempt_at = ?,
       checked_at = CASE WHEN ? = 'pending' THEN checked_at ELSE ? END WHERE phone = ?`,
  ).run(r.status, r.userId ?? null, r.message ?? null, nowIso, r.status, nowIso, phone);
}

export function countLookupAttemptsSince(db: DatabaseSync, sinceIso: string): number {
  return Number((db.prepare("SELECT COUNT(*) AS n FROM phone_lookups WHERE last_attempt_at >= ?").get(sinceIso) as { n: number }).n);
}

export function lastLookupAttemptAt(db: DatabaseSync): string | null {
  return (db.prepare("SELECT MAX(last_attempt_at) AS t FROM phone_lookups").get() as { t: string | null }).t;
}

export function getPhoneLookups(db: DatabaseSync, phones: readonly string[]): PhoneLookupRow[] {
  const stmt = db.prepare("SELECT * FROM phone_lookups WHERE phone = ?");
  return phones
    .map((p) => stmt.get(p) as Record<string, unknown> | undefined)
    .filter((r): r is Record<string, unknown> => !!r)
    .map((r) => ({
      phone: String(r.phone),
      status: r.status as PhoneLookupRow["status"],
      userId: (r.user_id as string | null) ?? null,
      resultMessage: (r.result_message as string | null) ?? null,
      attempts: Number(r.attempts),
      requestedAt: String(r.requested_at),
      checkedAt: (r.checked_at as string | null) ?? null,
    }));
}
