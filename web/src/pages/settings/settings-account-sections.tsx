import { useDashboardShell } from "../../layout/dashboard-shell-context";
import { WhatsAppAccountPanel } from "../whatsapp-account/whatsapp-account-panel";
import { SeenSyncCard } from "./seen-sync-card";

/** Cài đặt > Tài khoản WhatsApp (trước là trang riêng): nick đang dùng, đăng nhập QR, đổi nick, Chỉ đọc */
export function AccountSection() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <SectionTitle title="Tài khoản WhatsApp" hint="Liên kết, đổi số và trạng thái nghe tin" />
      <WhatsAppAccountPanel />
    </div>
  );
}

/** Cài đặt > Đồng bộ: đồng bộ đã đọc sang điện thoại */
export function SyncSection() {
  const { session } = useDashboardShell();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <SectionTitle title="Đồng bộ" hint="Đồng bộ đã đọc giữa dashboard và điện thoại" />
      {session?.account ? (
        <>
          <SeenSyncCard key={session.account.id} readOnly={session.account.readOnly} />
        </>
      ) : (
        <p className="text-[14px] text-ink-soft">Chưa có số WhatsApp nào. Liên kết ở mục Tài khoản WhatsApp trước.</p>
      )}
    </div>
  );
}

function SectionTitle({ title, hint }: { title: string; hint: string }) {
  return (
    <div>
      <h2 className="text-[18px] font-semibold text-ink">{title}</h2>
      <p className="text-[13.5px] text-ink-soft">{hint}</p>
    </div>
  );
}
