import { useState, type FormEvent } from "react";
import { api, errorText } from "../dashboard-api-client";
import { SecretInput } from "../shared/secret-input";
import { useAuthT } from "../i18n/auth.catalog";
import { btnClass } from "../shared/ui-bits";

const MIN_LENGTH = 8;

/**
 * Lần đầu mở dashboard: tạo mật khẩu + nhập lại. Máy chủ chỉ nhận khi CHƯA có mật
 * khẩu nào (tạo đè bị từ chối), lưu dạng băm. Tạo xong là đăng nhập luôn.
 */
export function FirstPasswordSetupForm({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { t, tr } = useAuthT();

  const length = [...password.normalize("NFC")].length;
  const tooShort = password.length > 0 && length < MIN_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== password;
  const canSubmit = !busy && length >= MIN_LENGTH && confirm === password;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError("");
    try {
      await api.setupPassword(password, confirm);
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <p className="mb-4 rounded-xl bg-brand-50 px-3.5 py-3 text-[13px] leading-relaxed text-ink dark:bg-brand-500/15">
        {t("firstTimeIntro")}
      </p>

      <label htmlFor="new-password" className="mb-1.5 block text-[13px] font-bold text-ink">
        {t("newPassword")}
      </label>
      <SecretInput id="new-password" value={password} onChange={setPassword} autoFocus className="mb-1" />
      <p className={`mb-3 text-[12px] ${tooShort ? "font-bold text-ink" : "text-ink-soft"}`}>
        {tooShort ? t("minLengthNow", { min: MIN_LENGTH, length }) : t("minLength", { min: MIN_LENGTH })}
      </p>

      <label htmlFor="confirm-password" className="mb-1.5 block text-[13px] font-bold text-ink">
        {t("confirmPassword")}
      </label>
      <SecretInput id="confirm-password" value={confirm} onChange={setConfirm} className="mb-1" />
      <p className="mb-3 min-h-[18px] text-[12px] text-ink">{mismatch ? t("mismatch") : ""}</p>

      {error && <p className="mb-3 text-[13px] text-ink">✕ {error}</p>}
      <button type="submit" disabled={!canSubmit} className={`${btnClass("primary", "lg")} w-full`}>
        {busy ? t("creating") : t("createPassword")}
      </button>
      <p className="mt-3 text-center text-[12px] leading-relaxed text-ink-soft">
        {tr("forgotPassword", { command: <code className="font-mono">pnpm reset-password</code> })}
      </p>
    </form>
  );
}
