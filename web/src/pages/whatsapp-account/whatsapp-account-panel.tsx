import { useCallback, useEffect, useState } from "react";
import type { AccountSummary, SessionStatus } from "../../archive-api-types";
import { api, errorText } from "../../dashboard-api-client";
import { useDashboardShell } from "../../layout/dashboard-shell-context";
import { useConfirmDialog } from "../../shared/confirm-dialog";
import { ErrorNote } from "../../shared/ui-bits";
import { WhatsAppLinkChooser, WhatsAppLinkPanel } from "./whatsapp-link-panel";
import { nickLabel, WhatsAppNumberListCard } from "./whatsapp-number-list-card";
import { WhatsAppSessionStatusCard, type SessionAction } from "./whatsapp-session-status-card";

type Action = SessionAction | "switch";

/**
 * Số đang dùng (trạng thái nghe tin, Dừng / Hủy liên kết), liên kết thiết bị (QR hoặc mã ghép), danh sách số (chuyển số,
 * Chỉ đọc, thêm số). Dùng ở mục "Tài khoản WhatsApp" của cửa sổ Cài đặt, và ở trang lần đầu khi chưa có số nào.
 */
export function WhatsAppAccountPanel() {
  const { session, applySession, me } = useDashboardShell();
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<AccountSummary[] | null>(null);
  /** Đang chọn cách liên kết (QR / mã ghép) */
  const [choosing, setChoosing] = useState(false);
  const { confirm, confirmDialog } = useConfirmDialog();

  const loadAccounts = useCallback(() => {
    api
      .accounts()
      .then((r) => setAccounts(r.accounts))
      .catch((err: unknown) => setError(errorText(err)));
  }, []);
  // Tải lại danh sách khi số đang dùng hoặc trạng thái đổi (vừa liên kết xong, vừa hủy liên kết...)
  useEffect(loadAccounts, [loadAccounts, session?.account?.id, session?.state]);

  async function run(action: Action, call: () => Promise<SessionStatus>) {
    setBusy(action);
    setError(null);
    try {
      applySession(await call());
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
    }
  }

  async function startLink(phone?: string) {
    if (session?.state === "running" || session?.state === "logging_in") {
      const ok = await confirm({
        title: "Liên kết số khác?",
        message:
          "Số đang dùng sẽ dừng nghe tin trong lúc liên kết (khóa vẫn giữ, chuyển lại không cần liên kết lại). Liên kết số nào thì kho chuyển sang số đó.",
        confirmLabel: "Tạo mã",
        tone: "normal",
      });
      if (!ok) return;
    }
    setChoosing(false);
    await run("link", () => api.sessionLink(phone));
  }

  async function switchTo(target: AccountSummary) {
    const current = accounts?.find((a) => a.active);
    const ok = await confirm({
      title: `Chuyển sang ${nickLabel(target)}?`,
      message:
        `${current ? `Số ${nickLabel(current)} sẽ dừng nghe tin, dữ liệu vẫn giữ nguyên. ` : ""}` +
        "Khi quay lại một số, tin đến trong lúc số đó không chạy được điện thoại gửi bù (nếu số đó không quá 14 ngày không mở WhatsApp)." +
        (target.hasCredentials ? "" : " Số này cần liên kết lại sau khi chuyển."),
      confirmLabel: "Chuyển",
      tone: "normal",
    });
    if (ok) await run("switch", () => api.activateAccount(target.id));
  }

  async function toggleReadOnly(target: AccountSummary) {
    if (target.readOnly) {
      const ok = await confirm({
        title: `Mở gửi tin cho ${nickLabel(target)}?`,
        message:
          "Sau khi mở, Claude (qua MCP) và dashboard gửi được tin thay số này - chỉ tới hội thoại đã có hoặc người trong danh bạ. Chỉ mở với số của chính bạn - số mượn hay số đang thử thì để Chỉ đọc.",
        confirmLabel: "Mở gửi tin",
        tone: "danger",
      });
      if (!ok) return;
    }
    setBusy("switch");
    setError(null);
    try {
      setAccounts((await api.setAccountReadOnly(target.id, !target.readOnly)).accounts);
      applySession(await api.session());
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
    }
  }

  if (!session) return null;
  const qrPending = session.state === "qr_pending";

  return (
    <div className="space-y-5">
      {error && <ErrorNote message={error} />}

      {session.account && !choosing && (
        <WhatsAppSessionStatusCard session={session} busy={busy} timeZone={me.timeZone} onRun={run} onLink={() => setChoosing(true)} confirm={confirm} />
      )}
      {!qrPending && (choosing || !session.account) && (
        <WhatsAppLinkChooser busy={busy !== null} onStart={(phone) => void startLink(phone)} onCancel={session.account ? () => setChoosing(false) : undefined} />
      )}

      {qrPending && (
        <WhatsAppLinkPanel
          session={session}
          busy={busy !== null}
          // Máy chủ chỉ tạo luồng liên kết mới khi không còn luồng nào đang chờ: hủy luồng cũ trước
          onRegenerate={() => run("link", async () => (await api.sessionStop(), api.sessionLink()))}
          onCancel={() => run("stop", api.sessionStop)}
        />
      )}

      {(accounts?.length ?? 0) > 0 && (
        <WhatsAppNumberListCard
          accounts={accounts}
          busy={busy !== null || qrPending}
          canAdd={!qrPending}
          timeZone={me.timeZone}
          onSwitch={switchTo}
          onAdd={() => setChoosing(true)}
          onToggleReadOnly={toggleReadOnly}
        />
      )}

      {confirmDialog}
    </div>
  );
}
