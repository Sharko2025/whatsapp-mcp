import { useState } from "react";
import { api, errorText } from "../dashboard-api-client";
import { useDashboardShell } from "../layout/dashboard-shell-context";
import { useSharedT } from "../i18n/shared.catalog";
import { useConfirmDialog } from "./confirm-dialog";
import { IconWarning } from "./dashboard-icons";
import { formatDateTime } from "./format-archive-time";

/**
 * Dải đỏ khi khóa khẩn cấp đang bật, kèm nút mở khóa. Không render gì khi khóa
 * tắt - đặt ở đầu trang nào cần nhắc là xong.
 */
export function KillSwitchBanner() {
  const { killSwitch, applyKillSwitch, me } = useDashboardShell();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirmDialog();
  const { t } = useSharedT();

  if (!killSwitch?.killed) return null;

  async function unlock() {
    const ok = await confirm({
      title: t("killConfirmTitle"),
      message: t("killConfirmBody"),
      confirmLabel: t("killUnlock"),
      tone: "normal",
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      applyKillSwitch((await api.setKillSwitch(false)).killSwitch);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-brand-200 bg-brand-100 px-4 py-3 sm:flex-row sm:items-center">
      <IconWarning size={22} className="shrink-0 text-ink" />
      <div className="min-w-0 flex-1 text-[13px] text-ink">
        <div className="font-bold">{t("killBanner")}</div>
        <div className="mt-0.5 break-words">
          {killSwitch.reason ? t("killReason", { reason: killSwitch.reason }) : ""}
          {t("killSince", { time: formatDateTime(killSwitch.changedAt, me.timeZone) })}
        </div>
        {error && <div className="mt-1 font-bold">✕ {error}</div>}
      </div>
      <button
        type="button"
        onClick={unlock}
        disabled={busy}
        className="shrink-0 rounded-lg bg-ink px-4 py-2 text-[14px] font-bold text-surface hover:bg-ink/85 disabled:opacity-50"
      >
        {busy ? t("killUnlocking") : t("killUnlock")}
      </button>
      {confirmDialog}
    </div>
  );
}
