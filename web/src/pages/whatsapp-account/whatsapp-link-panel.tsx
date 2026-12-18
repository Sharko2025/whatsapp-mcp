import { useState } from "react";
import type { QrStatus, SessionStatus } from "../../archive-api-types";
import { IconQr, IconRefresh } from "../../shared/action-and-media-icons";
import { BTN_PRIMARY, BTN_SECONDARY, SectionCard } from "../../shared/ui-bits";

const STATUS_TEXT: Record<QrStatus, string> = {
  waiting_scan: "Trên điện thoại: WhatsApp > Cài đặt > Thiết bị đã liên kết > Liên kết thiết bị, rồi quét mã này.",
  waiting_code:
    "Trên điện thoại: WhatsApp > Cài đặt > Thiết bị đã liên kết > Liên kết thiết bị > Liên kết bằng số điện thoại, rồi nhập mã này.",
  expired: 'Mã đã hết hạn. Bấm "Tạo mã mới" để lấy mã khác.',
  declined: "Bạn đã từ chối liên kết trên điện thoại.",
};

/** Base64 ảnh hợp lệ thì mới ghép vào data URI - chuỗi lạ thì coi như chưa có ảnh */
const BASE64 = /^[A-Za-z0-9+/=\s]+$/;
/** Mã ghép WhatsApp: 8 ký tự chữ / số */
const PAIRING = /^[A-Z0-9]{8}$/i;

/**
 * Chọn cách liên kết: mã QR (mặc định), hoặc mã ghép 8 ký tự khi máy không quét được (nhập số điện thoại, có mã nước).
 * Dùng khi chưa có số nào, và khi bấm Liên kết / Liên kết số khác.
 */
export function WhatsAppLinkChooser({ busy, onStart, onCancel }: { busy: boolean; onStart: (phone?: string) => void; onCancel?: () => void }) {
  const [phone, setPhone] = useState("");
  const digits = phone.replace(/\D/g, "");
  return (
    <SectionCard title="Liên kết WhatsApp" subtitle="Kho chạy như một thiết bị liên kết (giống WhatsApp Web) - điện thoại vẫn dùng bình thường">
      <div className="space-y-4 text-[14px] leading-relaxed text-ink-soft">
        <p>
          Nên dùng <b>số phụ</b> trước. Điện thoại phải mở WhatsApp ít nhất 14 ngày một lần, nếu không WhatsApp tự gỡ thiết bị liên kết.
          Lịch sử cũ chỉ có phần điện thoại chọn gửi lúc liên kết.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={() => onStart()}>
            <IconQr size={16} /> Liên kết bằng mã QR
          </button>
          {onCancel && (
            <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={onCancel}>
              Để sau
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <input
            type="tel"
            inputMode="tel"
            placeholder="Số điện thoại có mã nước, vd 84901234567"
            className="min-w-[16rem] flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-[14px] text-ink"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <button type="button" className={BTN_SECONDARY} disabled={busy || digits.length < 8 || digits.length > 15} onClick={() => onStart(digits)}>
            Lấy mã ghép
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
  const image = session.qrImageBase64 && BASE64.test(session.qrImageBase64) ? session.qrImageBase64 : null;
  const code = session.pairingCode && PAIRING.test(session.pairingCode) ? session.pairingCode.toUpperCase() : null;
  const status = session.qrStatus;
  const canRegenerate = status === "expired" || status === "declined";

  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-line bg-tile/40 p-5 text-center sm:flex-row sm:items-start sm:text-left">
      <div className="flex h-56 w-56 shrink-0 items-center justify-center rounded-xl border border-line bg-white p-2">
        {code ? (
          <span className="font-mono text-[28px] font-semibold tracking-[0.2em] text-slate-900">
            {code.slice(0, 4)}-{code.slice(4)}
          </span>
        ) : image && status !== "expired" ? (
          <img src={`data:image/gif;base64,${image}`} alt="Mã QR liên kết WhatsApp" className="h-full w-full object-contain [image-rendering:pixelated]" />
        ) : (
          <span className="animate-pulse text-[13px] text-slate-500">{status === "expired" ? "Mã đã hết hạn" : "Đang tạo mã..."}</span>
        )}
      </div>
      <div className="min-w-0 space-y-3">
        <div className="text-[15px] font-semibold text-ink">{code || status === "waiting_code" ? "Liên kết bằng mã ghép" : "Liên kết bằng mã QR"}</div>
        <p className="text-[14px] leading-relaxed text-ink-soft">{status ? STATUS_TEXT[status] : "Đang chờ WhatsApp tạo mã..."}</p>
        <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
          {canRegenerate && (
            <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={onRegenerate}>
              <IconRefresh size={16} /> Tạo mã mới
            </button>
          )}
          <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={onCancel}>
            Hủy
          </button>
        </div>
      </div>
    </div>
  );
}
