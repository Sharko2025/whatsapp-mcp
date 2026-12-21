import { removeAuthFile } from "../whatsapp/encrypted-auth-store.js";
import type { QrStatus } from "../dashboard/dashboard-api-contract.js";
import type { LinkedDevice, WhatsAppConnector } from "../whatsapp/whatsapp-port.js";
import { sessionT } from "../i18n/server-text.js";

/** Mã QR của WhatsApp đổi khoảng 20 giây một lần; sau chừng này mã mà chưa quét thì dừng (người dùng bấm lại) */
const MAX_QR_CODES = 6;

export type LinkSnapshot = { pending: boolean; imageBase64: string | null; pairingCode: string | null; status: QrStatus | null; error: string | null };

/**
 * Một lượt liên kết thiết bị trên dashboard: mã QR, hoặc mã ghép 8 ký tự khi người dùng nhập số điện thoại. Chưa gắn
 * với số nào: liên kết xong mới biết là số nào, `onLinked` lo phần chọn thư mục số và chạy phiên.
 *
 * Số thế hệ (`gen`): Hủy / đổi số tăng số này, nên điện thoại xác nhận SAU khi đã hủy thì kết quả bị bỏ (xóa file
 * khóa tạm), không liên kết ngầm.
 */
export class WhatsAppLinkFlow {
  private gen = 0;
  private pending = false;
  private image: string | null = null;
  private code: string | null = null;
  private status: QrStatus | null = null;
  private error: string | null = null;
  private abortCurrent: (() => void) | null = null;

  constructor(private readonly connector: WhatsAppConnector) {}

  snapshot(): LinkSnapshot {
    return {
      pending: this.pending,
      imageBase64: this.pending ? this.image : null,
      pairingCode: this.pending ? this.code : null,
      status: this.pending ? this.status : null,
      error: this.error,
    };
  }

  /** Bắt đầu liên kết (không chờ). `authFile` = file khóa tạm của lượt này; lượt cũ còn dở thì hủy trước */
  start(o: { authFile: string; keyHex: string; phone?: string }, onLinked: (device: LinkedDevice, authFile: string) => Promise<void>): void {
    this.cancel();
    const my = this.gen;
    let qrCount = 0;
    this.pending = true;
    this.image = null;
    this.code = null;
    this.status = o.phone ? "waiting_code" : "waiting_scan";
    this.error = null;
    const flow = this.connector.link({
      authFile: o.authFile,
      keyHex: o.keyHex,
      phone: o.phone,
      onEvent: (e) => {
        if (my !== this.gen) return;
        if (e.type === "qr") {
          this.image = e.imageBase64;
          this.status = "waiting_scan";
          if (++qrCount > MAX_QR_CODES) {
            this.status = "expired";
            flow.abort();
          }
        } else if (e.type === "pairing_code") {
          this.code = e.code;
          this.status = "waiting_code";
        }
      },
    });
    this.abortCurrent = flow.abort;
    flow.done
      .then(async (device) => {
        if (my !== this.gen) return void (device && removeAuthFile(o.authFile));
        this.finish(my, null);
        if (!device) return void (this.error = sessionT().t(this.status === "expired" ? "qrExpired" : "linkIncomplete"));
        await onLinked(device, o.authFile);
      })
      .catch((err: unknown) => {
        if (my !== this.gen) return;
        this.finish(my, sessionT().t("linkFailed", { detail: err instanceof Error ? err.message : String(err) }));
      });
  }

  /** Hủy lượt đang chờ (nếu có); xóa lỗi cũ */
  cancel(): void {
    this.gen++;
    this.abortCurrent?.();
    this.abortCurrent = null;
    this.pending = false;
    this.image = null;
    this.code = null;
    this.status = null;
    this.error = null;
  }

  private finish(my: number, error: string | null): void {
    if (my !== this.gen) return;
    this.abortCurrent = null;
    this.pending = false;
    this.error = error;
  }
}
