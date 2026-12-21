import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api, ApiError, errorText } from "../dashboard-api-client";
import { useAuthT } from "../i18n/auth.catalog";
import { LangSwitch } from "../shared/lang-switch";
import { safeNextPath } from "../shared/safe-next-path";
import { SecretInput } from "../shared/secret-input";
import { btnClass, ErrorNote, LoadingText } from "../shared/ui-bits";
import { FirstPasswordSetupForm } from "./first-password-setup-form";

type Mode = "loading" | "setup" | "login";

/**
 * Cửa vào dashboard. Hỏi máy chủ đã có mật khẩu chưa: chưa có thì hiện form TẠO mật
 * khẩu lần đầu, có rồi thì form đăng nhập. Đang có phiên hợp lệ thì vào thẳng.
 */
export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<Mode>("loading");
  const [gateError, setGateError] = useState("");
  const { t } = useAuthT();
  const goNext = useCallback(() => navigate(safeNextPath(params.get("next")), { replace: true }), [navigate, params]);

  const check = useCallback(() => {
    setGateError("");
    setMode("loading");
    api
      .authStatus()
      .then((s) => {
        if (s.passwordSet && s.loggedIn) goNext();
        else setMode(s.passwordSet ? "login" : "setup");
      })
      .catch((err: unknown) => setGateError(errorText(err)));
  }, [goNext]);

  useEffect(() => {
    check();
  }, [check]);

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center bg-canvas px-4">
      {/* Chọn ngôn ngữ ở góc trên phải, như trang đăng nhập gateway */}
      <LangSwitch className="absolute right-5 top-4" />
      <div className="gc-card w-full max-w-sm p-8">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <img src="/brand/pebsteel-logo-fullcolor.svg" alt="Pebsteel" className="block dark:hidden" style={{ height: 112, width: "auto" }} />
          <img src="/brand/pebsteel-logo-white.svg" alt="Pebsteel" className="hidden dark:block" style={{ height: 112, width: "auto" }} />
          <div className="text-[20px] font-bold tracking-tight text-ink">WhatsApp MCP</div>
          <div className="text-[13px] text-ink-soft">{t("tagline")}</div>
        </div>

        {gateError ? (
          <ErrorNote message={gateError} onRetry={check} />
        ) : mode === "loading" ? (
          <LoadingText />
        ) : mode === "setup" ? (
          <FirstPasswordSetupForm onDone={goNext} />
        ) : (
          <PasswordLoginForm onDone={goNext} onNoPassword={() => setMode("setup")} />
        )}
      </div>
    </div>
  );
}

function PasswordLoginForm({ onDone, onNoPassword }: { onDone: () => void; onNoPassword: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { t } = useAuthT();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.login(password);
      onDone();
    } catch (err) {
      // Mật khẩu vừa bị đặt lại (pnpm reset-password) trong lúc trang đang mở
      if (err instanceof ApiError && err.status === 409) return onNoPassword();
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label htmlFor="dashboard-password" className="mb-1.5 block text-[13px] font-bold text-ink">
        {t("passwordLabel")}
      </label>
      <SecretInput id="dashboard-password" value={password} onChange={setPassword} autoFocus className="mb-3" />
      {error && <p className="mb-3 text-[13px] text-ink">✕ {error}</p>}
      <button type="submit" disabled={busy || password.length === 0} className={`${btnClass("primary", "lg")} w-full`}>
        {busy ? t("signingIn") : t("signIn")}
      </button>
    </form>
  );
}
