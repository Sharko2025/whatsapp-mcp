import type { SessionStatus } from "../../archive-api-types";
import { api } from "../../dashboard-api-client";
import { IconPlay, IconQr, IconStop } from "../../shared/action-and-media-icons";
import type { ConfirmOptions } from "../../shared/confirm-dialog";
import { ContactAvatar } from "../../shared/contact-avatar";
import { IconLogout } from "../../shared/dashboard-icons";
import { formatDateTime } from "../../shared/format-archive-time";
import { listenerRetryText, sessionStateLabel, sessionTone } from "../../shared/session-state-labels";
import { Badge, BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, InfoTile, SectionCard } from "../../shared/ui-bits";
import { useWhatsAppAccountT } from "../../i18n/whatsappAccount.catalog";

export type SessionAction = "link" | "start" | "stop" | "logout" | "reconnect";

/** Thẻ "Số đang dùng": ai, đang nghe tin không, và các nút Chạy / Dừng / Hủy liên kết / liên kết lại */
export function WhatsAppSessionStatusCard({
  session: s,
  busy,
  timeZone,
  onRun,
  onLink,
  confirm,
}: {
  session: SessionStatus;
  busy: string | null;
  timeZone: string;
  onRun: (action: SessionAction, call: () => Promise<SessionStatus>) => Promise<void>;
  /** Mở bước liên kết (chọn QR hay mã ghép) */
  onLink: () => void;
  confirm: (o: ConfirmOptions) => Promise<boolean>;
}) {
  const { t, tr, lang } = useWhatsAppAccountT();
  const name = s.account?.displayName ?? s.displayName ?? s.account?.id ?? "?";
  const needsRelogin = s.state === "gave_up" || s.state === "error";
  const canQr = s.state === "logged_out" || needsRelogin;
  const canStart = (s.state === "stopped" || needsRelogin) && s.account?.hasCredentials === true;
  const canStop = s.state === "running" || s.state === "logging_in";
  const canLogout = s.account?.hasCredentials === true && s.state !== "qr_pending";
  // WhatsApp vừa đóng kết nối, kho đang chờ tự nối lại: nói rõ, không cần liên kết lại
  const waiting = listenerRetryText(s, timeZone, lang);

  async function stop() {
    const ok = await confirm({
      title: t("stopTitle"),
      message: t("stopMessage"),
      confirmLabel: t("stopConfirm"),
      tone: "normal",
    });
    if (ok) await onRun("stop", api.sessionStop);
  }

  async function logout() {
    const ok = await confirm({
      title: t("unlinkTitle", { name }),
      message: t("unlinkMessage"),
      confirmLabel: t("unlinkConfirm"),
    });
    if (ok) await onRun("logout", api.sessionLogout);
  }

  return (
    <SectionCard
      title={t("inUseTitle")}
      subtitle={t("inUseSubtitle")}
      aside={<Badge tone={sessionTone(s)}>{sessionStateLabel(s.state, lang)}</Badge>}
    >
      <div className="mb-4 flex items-center gap-3">
        <ContactAvatar name={name} seed={s.account?.uid ?? s.account?.id ?? "số"} url={s.account?.avatarUrl} size="lg" />
        <div className="min-w-0">
          <div className="truncate text-[16px] font-bold text-ink">{name}</div>
          <div className="truncate font-mono text-[12px] text-ink-soft">{s.selfUid ?? s.account?.uid ?? s.account?.id}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <InfoTile
          label={t("listener")}
          value={s.listenerConnected ? t("connected") : t("notConnected")}
          hint={
            s.listenerConnected
              ? t("newMessagesArriving")
              : s.listenerRetryAt
                ? t("retryAt", { time: formatDateTime(s.listenerRetryAt, timeZone) })
                : t("newMessagesNotArriving")
          }
        />
        <InfoTile label={t("lastHeartbeat")} value={formatDateTime(s.lastHeartbeatAt, timeZone)} />
      </div>

      {waiting && (
        <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-[13px] leading-relaxed text-ink">
          {tr("waitingNote", { waiting, reconnectNow: <b>{t("reconnectNow")}</b> })}
        </div>
      )}
      {needsRelogin && (
        <div className="mt-4 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3 text-[13px] leading-relaxed text-ink">
          ✕{" "}
          {s.state === "gave_up" ? t("gaveUp") : t("openFailed")}
          {tr("reloginNote", { relink: <b>{t("relink")}</b>, run: <b>{t("run")}</b> })}
        </div>
      )}
      {s.lastError && (
        <p className="mt-3 break-words text-[12px] text-ink-soft">
          {tr("lastError", { error: <span className="font-mono text-ink">{s.lastError}</span> })}
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-2">
        {canQr && (
          <button type="button" className={BTN_PRIMARY} disabled={busy !== null} onClick={onLink}>
            <IconQr size={16} /> {needsRelogin || s.state === "logged_out" ? t("relink") : t("link")}
          </button>
        )}
        {canStart && (
          <button type="button" className={BTN_SECONDARY} disabled={busy !== null} onClick={() => onRun("start", api.sessionStart)}>
            <IconPlay size={16} /> {busy === "start" ? t("running") : t("run")}
          </button>
        )}
        {waiting && (
          <button type="button" className={BTN_PRIMARY} disabled={busy !== null} onClick={() => onRun("reconnect", api.sessionReconnect)}>
            <IconPlay size={16} /> {busy === "reconnect" ? t("reconnecting") : t("reconnectNow")}
          </button>
        )}
        {canStop && (
          <button type="button" className={BTN_SECONDARY} disabled={busy !== null} onClick={stop}>
            <IconStop size={16} /> {busy === "stop" ? t("stopping") : t("stop")}
          </button>
        )}
        {canLogout && (
          <button type="button" className={BTN_DANGER} disabled={busy !== null} onClick={logout}>
            <IconLogout size={16} /> {busy === "logout" ? t("unlinking") : t("unlink")}
          </button>
        )}
      </div>
      {s.state === "stopped" && (
        <p className="mt-3 text-[12px] text-ink-soft">
          {tr("stoppedNote", { run: <b>{t("run")}</b> })}
        </p>
      )}
    </SectionCard>
  );
}
