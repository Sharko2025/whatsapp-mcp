import { useEffect, useRef } from "react";
import { Navigate } from "react-router-dom";
import { useDashboardShell } from "../../layout/dashboard-shell-context";
import { PageHeader } from "../../layout/page-header";
import { IconSignal } from "../../shared/dashboard-icons";
import { useWhatsAppAccountT } from "../../i18n/whatsappAccount.catalog";
import { WhatsAppAccountPanel } from "./whatsapp-account-panel";

/**
 * Địa chỉ /whatsapp. Tài khoản WhatsApp là một mục của cửa sổ Cài đặt, nhưng LẦN ĐẦU (chưa có số nào) trang này là chỗ
 * liên kết thiết bị - shell đưa mọi trang về đây cho tới khi có số. Đã có số (link cũ, dấu trang): mở cửa sổ Cài đặt ở mục
 * Tài khoản WhatsApp rồi về Hội thoại. Vừa liên kết xong số đầu tiên thì chỉ về Hội thoại, không bật cửa sổ.
 */
export function WhatsAppAccountRoute() {
  const { session, openSettings } = useDashboardShell();
  const { t } = useWhatsAppAccountT();
  const hadAccountOnEntry = useRef(session?.account != null);
  const hasAccount = session?.account != null;

  useEffect(() => {
    if (hasAccount && hadAccountOnEntry.current) openSettings("account");
  }, [hasAccount, openSettings]);

  if (!session) return null;
  if (hasAccount) return <Navigate to="/threads" replace />;
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader icon={IconSignal} title={t("pageTitle")} subtitle={t("pageSubtitle")} />
      <WhatsAppAccountPanel />
    </div>
  );
}
