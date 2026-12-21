import { useDashboardShell } from "../../layout/dashboard-shell-context";
import { WhatsAppAccountPanel } from "../whatsapp-account/whatsapp-account-panel";
import { useSettingsT } from "../../i18n/settings.catalog";
import { SeenSyncCard } from "./seen-sync-card";

/** Cài đặt > Tài khoản WhatsApp (trước là trang riêng): nick đang dùng, đăng nhập QR, đổi nick, Chỉ đọc */
export function AccountSection() {
  const { t } = useSettingsT();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <SectionTitle title={t("menuAccount")} hint={t("accountHint")} />
      <WhatsAppAccountPanel />
    </div>
  );
}

/** Cài đặt > Đồng bộ: đồng bộ đã đọc sang điện thoại */
export function SyncSection() {
  const { session } = useDashboardShell();
  const { t } = useSettingsT();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <SectionTitle title={t("syncTitle")} hint={t("syncHint")} />
      {session?.account ? (
        <>
          <SeenSyncCard key={session.account.id} readOnly={session.account.readOnly} />
        </>
      ) : (
        <p className="text-[14px] text-ink-soft">{t("syncNoAccount")}</p>
      )}
    </div>
  );
}

function SectionTitle({ title, hint }: { title: string; hint: string }) {
  return (
    <div>
      <h2 className="text-[18px] font-bold text-ink">{title}</h2>
      <p className="text-[13.5px] text-ink-soft">{hint}</p>
    </div>
  );
}
