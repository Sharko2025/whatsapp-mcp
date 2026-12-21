import { useState } from "react";
import type { QrStatus, SessionStatus } from "../../archive-api-types";
import { IconQr, IconRefresh } from "../../shared/action-and-media-icons";
import { BTN_PRIMARY, BTN_SECONDARY, SectionCard } from "../../shared/ui-bits";
import { useWhatsAppAccountT } from "../../i18n/whatsappAccount.catalog";

const STATUS_KEY = {
  waiting_scan: "statusWaitingScan",
  waiting_code: "statusWaitingCode",
  expired: "statusExpired",
  declined: "statusDeclined",
} as const satisfies Record<QrStatus, string>;

/** Base64 ảnh hợp lệ thì mới ghép vào data URI - chuỗi lạ thì coi như chưa có ảnh */
const BASE64 = /^[A-Za-z0-9+/=\s]+$/;
/** Mã ghép WhatsApp: 8 ký tự chữ / số */
const PAIRING = /^[A-Z0-9]{8}$/i;

/**
 * Chọn cách liên kết: mã QR (mặc định), hoặc mã ghép 8 ký tự khi máy không quét được (nhập số điện thoại, có mã nước).
 * Dùng khi chưa có số nào, và khi bấm Liên kết / Liên kết số khác.
 */
export function WhatsAppLinkChooser({ busy, onStart, onCancel }: { busy: boolean; onStart: (phone?: string) => void; onCancel?: () => void }) {
  const { t, tr } = useWhatsAppAccountT();
  const [phone, setPhone] = useState("");
  const digits = phone.replace(/\D/g, "");
  return (
    <SectionCard title={t("linkTitle")} subtitle={t("linkSubtitle")}>
      <div className="space-y-4 text-[14px] leading-relaxed text-ink-soft">
        <p>{tr("linkIntro", { spare: <b>{t("spareNumber")}</b> })}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={() => onStart()}>
            <IconQr size={16} /> {t("linkWithQr")}
          </button>
          {onCancel && (
            <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={onCancel}>
              {t("later")}
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <input
            type="tel"
            inputMode="tel"
            placeholder={t("phonePlaceholder")}
            className="min-w-[16rem] flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-[14px] text-ink"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <button type="button" className={BTN_SECONDARY} disabled={busy || digits.length < 8 || digits.length > 15} onClick={() => onStart(digits)}>
            {t("getPairingCode")}
          </button>
        </div>
      </div>
    </SectionCard>
  );
}

/** Khung mã QR / mã ghép khi phiên đang ở `qr_pending`; trạng thái tự cập nhật nhờ vòng hỏi 2 giây ở shell */
export function WhatsAppLinkPanel({
  session,
  busy,
  onRegenerate,
  onCancel,
}: {
  session: SessionStatus;
  busy: boolean;
  onRegenerate: () => void;
  onCancel: () => void;
}) {
  const { t } = useWhatsAppAccountT();
  const image = session.qrImageBase64 && BASE64.test(session.qrImageBase64) ? session.qrImageBase64 : null;
  const code = session.pairingCode && PAIRING.test(session.pairingCode) ? session.pairingCode.toUpperCase() : null;
  const status = session.qrStatus;
  const canRegenerate = status === "expired" || status === "declined";

  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-line bg-tile/40 p-5 text-center sm:flex-row sm:items-start sm:text-left">
      <div className="flex h-56 w-56 shrink-0 items-center justify-center rounded-xl border border-line bg-white p-2">
        {code ? (
          <span className="font-mono text-[28px] font-bold tracking-[0.2em] text-[#2D2926]">
            {code.slice(0, 4)}-{code.slice(4)}
          </span>
        ) : image && status !== "expired" ? (
          <img src={`data:image/gif;base64,${image}`} alt={t("qrAlt")} className="h-full w-full object-contain [image-rendering:pixelated]" />
        ) : (
          <span className="animate-pulse text-[13px] text-[#6B6662]">{status === "expired" ? t("codeExpired") : t("creatingCode")}</span>
        )}
      </div>
      <div className="min-w-0 space-y-3">
        <div className="text-[15px] font-bold text-ink">{code || status === "waiting_code" ? t("linkWithPairingCode") : t("linkWithQr")}</div>
        <p className="text-[14px] leading-relaxed text-ink-soft">{status ? t(STATUS_KEY[status]) : t("waitingForCode")}</p>
        <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
          {canRegenerate && (
            <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={onRegenerate}>
              <IconRefresh size={16} /> {t("newCode")}
            </button>
          )}
          <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={onCancel}>
            {t("cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}
