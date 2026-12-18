import type { AccountSummary } from "../../archive-api-types";
import { IconQr } from "../../shared/action-and-media-icons";
import { ContactAvatar } from "../../shared/contact-avatar";
import { formatDateTime } from "../../shared/format-archive-time";
import { Badge, BTN_SECONDARY, EmptyState, LoadingText, SectionCard } from "../../shared/ui-bits";

export const nickLabel = (a: Pick<AccountSummary, "displayName" | "id">) => a.displayName ?? a.id;

/**
 * Danh sách số WhatsApp đã từng liên kết trên máy này. Mỗi lúc chỉ một số chạy; chuyển số không xóa gì - dữ liệu từng
 * số giữ riêng, quay lại thì nối tiếp. Số Chỉ đọc (mặc định của số mới) chỉ nghe + lưu tin, không gửi gì.
 */
export function WhatsAppNumberListCard({
  accounts,
  busy,
  canAdd,
  timeZone,
  onSwitch,
  onAdd,
  onToggleReadOnly,
}: {
  accounts: AccountSummary[] | null;
  busy: boolean;
  canAdd: boolean;
  timeZone: string;
  onSwitch: (a: AccountSummary) => void;
  onAdd: () => void;
  onToggleReadOnly: (a: AccountSummary) => void;
}) {
  return (
    <SectionCard
      title="Các số WhatsApp"
      subtitle="Mỗi lúc chỉ một số nghe tin. Chuyển số không xóa dữ liệu số cũ."
      aside={
        canAdd && (
          <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={onAdd}>
            <IconQr size={16} /> Liên kết số khác
          </button>
        )
      }
    >
      {accounts === null ? (
        <LoadingText />
      ) : accounts.length === 0 ? (
        <EmptyState text="Chưa có số nào - liên kết thiết bị để thêm số đầu tiên." />
      ) : (
        <ul className="divide-y divide-line">
          {accounts.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              <ContactAvatar name={nickLabel(a)} seed={a.uid ?? a.id} url={a.avatarUrl} size="md" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-medium text-ink">{nickLabel(a)}</div>
                <div className="truncate text-[12px] text-ink-soft">
                  {a.uid ? `số ${a.uid}` : `thư mục ${a.id}`}
                  {a.lastActiveAt ? ` · dùng lần cuối ${formatDateTime(a.lastActiveAt, timeZone)}` : ""}
                  {!a.hasCredentials ? " · cần liên kết lại" : ""}
                </div>
              </div>
              {a.readOnly && <Badge tone="amber">Chỉ đọc</Badge>}
              <button
                type="button"
                className={BTN_SECONDARY}
                disabled={busy}
                onClick={() => onToggleReadOnly(a)}
                title={a.readOnly ? "Cho phép soạn và gửi tin qua số này" : "Chỉ nghe và lưu tin, không gửi gì qua số này"}
              >
                {a.readOnly ? "Mở gửi tin" : "Chuyển sang Chỉ đọc"}
              </button>
              {a.active ? (
                <Badge tone="blue">Đang dùng</Badge>
              ) : (
                <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={() => onSwitch(a)}>
                  Chuyển sang
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
