import type { AccountSummary } from "../../archive-api-types";
import { IconQr } from "../../shared/action-and-media-icons";
import { ContactAvatar } from "../../shared/contact-avatar";
import { formatDateTime } from "../../shared/format-archive-time";
import { Badge, BTN_SECONDARY, EmptyState, LoadingText, SectionCard } from "../../shared/ui-bits";
import { useWhatsAppAccountT } from "../../i18n/whatsappAccount.catalog";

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
  const { t } = useWhatsAppAccountT();
  return (
    <SectionCard
      title={t("numbersTitle")}
      subtitle={t("numbersSubtitle")}
      aside={
        canAdd && (
          <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={onAdd}>
            <IconQr size={16} /> {t("linkAnother")}
          </button>
        )
      }
    >
      {accounts === null ? (
        <LoadingText />
      ) : accounts.length === 0 ? (
        <EmptyState text={t("noNumbers")} />
      ) : (
        <ul className="divide-y divide-line">
          {accounts.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              <ContactAvatar name={nickLabel(a)} seed={a.uid ?? a.id} url={a.avatarUrl} size="md" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-bold text-ink">{nickLabel(a)}</div>
                <div className="truncate text-[12px] text-ink-soft">
                  {a.uid ? t("numberLine", { id: a.uid }) : t("folderLine", { id: a.id })}
                  {a.lastActiveAt ? t("lastUsed", { date: formatDateTime(a.lastActiveAt, timeZone) }) : ""}
                  {!a.hasCredentials ? t("needsRelink") : ""}
                </div>
              </div>
              {a.readOnly && <Badge tone="amber">{t("readOnly")}</Badge>}
              <button
                type="button"
                className={BTN_SECONDARY}
                disabled={busy}
                onClick={() => onToggleReadOnly(a)}
                title={a.readOnly ? t("allowSendingHint") : t("readOnlyHint")}
              >
                {a.readOnly ? t("turnSendingOn") : t("switchToReadOnly")}
              </button>
              {a.active ? (
                <Badge tone="blue">{t("inUse")}</Badge>
              ) : (
                <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={() => onSwitch(a)}>
                  {t("switchTo")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
