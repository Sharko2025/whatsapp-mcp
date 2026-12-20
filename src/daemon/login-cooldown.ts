/** Vừa mở phiên xong mà lại đòi mở: chặn, WhatsApp dễ nghi là máy khi mở phiên dồn dập */
export class LoginCooldownError extends Error {
  constructor(readonly secondsLeft: number) {
    super(`Vừa liên kết / mở phiên WhatsApp - đợi ${secondsLeft} giây nữa rồi thử lại (mở phiên dồn dập dễ bị WhatsApp nghi là máy)`);
  }
}

/**
 * Nhịp mở phiên WhatsApp: hai lần mở phiên (bằng khóa đã lưu, hoặc liên kết xong) cách nhau
 * tối thiểu `cooldownMs`. Tạo mã QR thì chỉ KIỂM (bị chặn nếu vừa đăng nhập) chứ không
 * tính là một lần: mã hết hạn / bấm nhầm từ chối thì tạo lại được ngay, vì lần nào
 * cũng cần người thật cầm điện thoại quét.
 */
export class LoginCooldown {
  private lastLoginAt = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly cooldownMs: number,
    private readonly now: () => number,
  ) {}

  /** Ném LoginCooldownError nếu chưa đủ nhịp */
  assertAllowed(): void {
    const waitMs = this.cooldownMs - (this.now() - this.lastLoginAt);
    if (waitMs > 0) throw new LoginCooldownError(Math.ceil(waitMs / 1000));
  }

  markLogin(): void {
    this.lastLoginAt = this.now();
  }
}
