import { useState } from "react";
import type { SettingsResponse } from "../../archive-api-types";
import { api, errorText } from "../../dashboard-api-client";
import { useArchiveTimeZone } from "../../layout/dashboard-shell-context";
import { IconLock } from "../../shared/action-and-media-icons";
import { useConfirmDialog } from "../../shared/confirm-dialog";
import { formatDateTime } from "../../shared/format-archive-time";
import { Badge, SectionCard, ToggleKnob } from "../../shared/ui-bits";
import { useSettingsT } from "../../i18n/settings.catalog";

const MAX_REASON = 200;

/**
 * Khóa khẩn cấp: bật là daemon ngừng gửi MỌI tin (lẻ, lô, hẹn giờ) ngay lập
 * tức; tin vẫn nằm trong hàng đợi, mở khóa là gửi tiếp. Hỏi xác nhận cả hai
 * chiều - bật nhầm thì tin hẹn giờ trễ, tắt nhầm thì tin lỡ duyệt bị gửi đi.
 */
export function KillSwitchPanel({
  killSwitch,
  onChanged,
}: {
  killSwitch: SettingsResponse["killSwitch"];
  onChanged: (r: SettingsResponse) => void;
}) {
  const tz = useArchiveTimeZone();
  const { t } = useSettingsT();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirmDialog();
  const killed = killSwitch.killed;

  async function toggle() {
    const ok = await confirm(
      killed
        ? {
            title: t("killUnlockTitle"),
            message: t("killUnlockMessage"),
            confirmLabel: t("killUnlockConfirm"),
            tone: "normal",
          }
        : {
            title: t("killLockTitle"),
            message: t("killLockMessage"),
            confirmLabel: t("killLockConfirm"),
          },
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      onChanged(await api.setKillSwitch(!killed, killed ? undefined : reason.trim() || undefined));
      setReason("");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionCard
      icon={IconLock}
      title={t("killTitle")}
      subtitle={t("killSubtitle")}
      aside={killed ? <Badge tone="red">{t("killOn")}</Badge> : <Badge tone="green">{t("killOff")}</Badge>}
    >
      <p className="text-[13px] text-ink-soft">
        {killed
          ? killSwitch.reason
            ? t("killOnSinceReason", { time: formatDateTime(killSwitch.changedAt, tz), reason: killSwitch.reason })
            : t("killOnSince", { time: formatDateTime(killSwitch.changedAt, tz) })
          : t("killLastChange", { time: formatDateTime(killSwitch.changedAt, tz) })}
      </p>

      {!killed && (
        <div className="mt-4">
          <label htmlFor="kill-reason" className="block text-[13px] font-bold text-ink">
            {t("killReason")}
          </label>
          <input
            id="kill-reason"
            value={reason}
            maxLength={MAX_REASON}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("killReasonPlaceholder")}
            className="gc-input mt-1.5 w-full"
          />
        </div>
      )}

      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        className={`mt-4 flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left disabled:opacity-60 ${
          killed ? "border-brand-200 bg-brand-50" : "border-line bg-tile/40 hover:bg-tile"
        }`}
      >
        <span className="text-[14px] font-bold text-ink">
          {busy ? t("killChanging") : killed ? t("killClickToUnlock") : t("killClickToLock")}
        </span>
        <ToggleKnob on={killed} tone="red" />
      </button>
      {error && <p className="mt-2 break-words text-[13px] text-ink">✕ {error}</p>}
      {confirmDialog}
    </SectionCard>
  );
}
