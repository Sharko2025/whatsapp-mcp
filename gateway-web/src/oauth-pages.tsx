import { useEffect, useState, type ReactNode } from "react";
import { api, type ConsentInfo, type ConsentResult, type OAuthErrorReason } from "./api";
import { useAccessT, useCommonT } from "./i18n";
import { Card, Center, ErrorText, LangSwitch, LOGO_FULL_COLOR, Logo, Soft, Title } from "./ui";

/**
 * Trang OAuth cho ChatGPT web (theo mockup đã duyệt): Trang đồng ý (/gw/oauth/consent) -> Đã kết nối / Đã từ chối (tự
 * chuyển về ứng dụng) · Không thể kết nối (/gw/oauth/error). Trang đăng nhập + "Chưa có tài khoản" thêm một dòng cho biết
 * ứng dụng nào đang xin kết nối (oauthAppFromNext).
 */

/** Tên ứng dụng theo tên miền trả về (giống appIdentity phía server) */
function appName(host: string): string {
  const h = host.toLowerCase();
  const under = (d: string) => h === d || h.endsWith(`.${d}`);
  if (under("chatgpt.com") || under("openai.com")) return "ChatGPT";
  if (under("claude.ai") || under("claude.com")) return "Claude";
  return h;
}

/** Đăng nhập để tiếp tục /oauth/authorize?...: ứng dụng nào đang xin kết nối (null nếu không phải luồng OAuth) */
export function oauthAppFromNext(next: string): { name: string; host: string } | null {
  if (!next.startsWith("/oauth/authorize?")) return null;
  try {
    const host = new URL(new URLSearchParams(next.slice(next.indexOf("?") + 1)).get("redirect_uri") ?? "").hostname;
    return host ? { name: appName(host), host } : null;
  } catch {
    return null;
  }
}

function Shell({ email, children }: { email?: string; children: ReactNode }) {
  const common = useCommonT();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center gap-3 border-b border-line bg-surface px-5 py-1">
        {/* Logo gốc cao 64px (nhỏ hơn mức tối thiểu 100px của bộ nhận diện: ngoại lệ cho thanh tiêu đề); lề âm bù khoảng trống trong viewBox */}
        <img src={LOGO_FULL_COLOR} alt="Pebsteel" style={{ height: 64, width: "auto", marginLeft: -13 }} />
        <span className="mr-auto text-[15px] font-bold text-brand-500">WhatsApp MCP</span>
        <LangSwitch />
        {email && (
          <span className="text-[12.5px] text-ink-soft">
            {email} ·{" "}
            <a className="text-brand-600 hover:underline" href="/auth/logout">
              {common.t("signOut")}
            </a>
          </span>
        )}
      </header>
      <div className="flex flex-1 items-center justify-center p-6">{children}</div>
    </div>
  );
}

function Field({ k, children }: { k: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b border-tile py-2 text-left text-[13.5px]">
      <span className="w-[140px] shrink-0 text-ink-soft">{k}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </div>
  );
}

export function OAuthConsentPage({ email }: { email: string }) {
  const { t, fmt } = useAccessT();
  const common = useCommonT();
  const r = new URLSearchParams(window.location.search).get("r") ?? "";
  const [info, setInfo] = useState<ConsentInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const [days, setDays] = useState(90);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<(ConsentResult & { allowed: boolean; days: number }) | null>(null);

  useEffect(() => {
    api
      .consent(r)
      .then((i) => {
        setInfo(i);
        setDays(i.defaultDays);
      })
      .catch(() => setFailed(true));
  }, [r]);

  // Đã trả lời: tự chuyển về ứng dụng sau chốc lát (mã cấp quyền chỉ sống 60 giây)
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => window.location.assign(result.redirect), 1500);
    return () => clearTimeout(timer);
  }, [result]);

  const answer = async (allow: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      setResult({ ...(await api.answerConsent(r, allow, days)), allowed: allow, days });
    } catch (e) {
      setErr(e instanceof Error ? e.message : common.t("error"));
      setBusy(false);
    }
  };

  if (failed) return <OAuthErrorPage reason="expired" />;
  if (!info) return <Shell email={email}><p className="text-[14px] text-ink-soft">{common.t("loading")}</p></Shell>;
  const app = info.app.name;
  const lifetimeLabel = (d: number) => (d === 0 ? t("lifetimeNever") : d === info.defaultDays ? t("lifetimeDaysDefault", { days: d }) : t("lifetimeDays", { days: d }));

  if (result) {
    return (
      <Shell email={email}>
        <Card>
          <Title>{result.allowed ? t("connectedTitle", { app }) : t("declinedTitle", { app })}</Title>
          <Soft>{t("returning", { app })}</Soft>
          {result.allowed && result.tokenName && (
            <div className="text-left">
              <Field k={t("connectionName")}>{result.tokenName}</Field>
              <Field k={t("expires")}>{result.expiresAt ? t("expiresOn", { date: fmt.date(result.expiresAt), days: result.days }) : t("lifetimeNever")}</Field>
            </div>
          )}
          <a className="btn btn-primary h-auto min-h-11 py-1.5" href={result.redirect}>
            {t("backTo", { app })}
          </a>
          {result.allowed && <p className="m-0 text-[12.5px] text-ink-soft">{t("revokeAnytime")}</p>}
        </Card>
      </Shell>
    );
  }

  const canSend = info.nick !== null && !info.nick.readOnly;
  return (
    <Shell email={email}>
      <div className="flex w-full max-w-[460px] flex-col gap-3">
        <div className="card flex flex-col gap-3.5 p-7">
          <Title>{t("consentTitle", { app })}</Title>
          <div>
            <Field k={t("fieldApp")}>
              <b>{app}</b> <span className="text-ink-soft">· {t("returnsTo", { host: info.app.host })}</span>
            </Field>
            <Field k={t("fieldAccount")}>{info.email}</Field>
            <Field k={t("fieldNumber")}>
              {info.nick ? (
                <>
                  {info.nick.name ?? "—"}{" "}
                  <span className={`ml-1 rounded-full px-2 py-0.5 text-[12px] font-bold text-ink ${canSend ? "bg-brand-50" : "bg-brand-100"}`}>
                    {canSend ? t("sendingOn") : t("readOnly")}
                  </span>
                </>
              ) : (
                <span className="text-ink-soft">{t("noNumber")}</span>
              )}
            </Field>
          </div>
          <div className="rounded-xl bg-tile px-4 py-3 text-left text-[13.5px]">
            <p className="m-0 mb-1.5 font-bold">{t("willBeAbleTo", { app })}</p>
            <p className="m-0">{t("canRead")}</p>
            {canSend ? <p className="m-0">{t("canSend")}</p> : <p className="m-0 text-ink-soft">{t("cannotSend")}</p>}
            <p className="m-0 mt-1.5 text-[12.5px] text-ink-soft">{canSend ? t("hintReadOnly") : t("hintSend")}</p>
          </div>
          <label className="flex flex-col gap-1 text-left text-[12.5px] font-bold text-ink-soft">
            <span>{t("expires")}</span>
            <select className="input font-normal text-ink" value={days} onChange={(e) => setDays(Number(e.target.value))}>
              {info.lifetimesDays.map((d) => (
                <option key={d} value={d}>
                  {lifetimeLabel(d)}
                </option>
              ))}
            </select>
            <span className="font-normal">{t("expiresHelp")}</span>
          </label>
          {days === 0 && <p className="m-0 rounded-lg bg-brand-100 px-3 py-2 text-left text-[12.5px] text-ink">{t("neverWarning")}</p>}
          {err && <ErrorText>{err}</ErrorText>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn h-auto min-h-11 py-1.5" disabled={busy} onClick={() => void answer(false)}>
              {t("deny")}
            </button>
            <button type="button" className="btn btn-primary h-auto min-h-11 py-1.5" disabled={busy} onClick={() => void answer(true)}>
              {t("allow")}
            </button>
          </div>
        </div>
        <p className="m-0 text-center text-[12px] text-ink-soft">{t("officeOnlyFooter")}</p>
      </div>
    </Shell>
  );
}

export function OAuthErrorPage({ reason }: { reason?: OAuthErrorReason }) {
  const { t, tr } = useAccessT();
  const q = new URLSearchParams(window.location.search);
  const key = reason ?? (q.get("reason") as OAuthErrorReason | null);
  const host = q.get("host");
  const body =
    key === "client"
      ? t("oauthErrorClient")
      : key === "redirect"
        ? host
          ? tr("oauthErrorRedirectHost", { host: <b className="text-ink">{host}</b> })
          : t("oauthErrorRedirect")
        : key === "disabled"
          ? t("oauthErrorDisabled")
          : t("oauthErrorExpired");
  return (
    <Center>
      <Card>
        <Logo />
        <Title>{t("oauthErrorTitle")}</Title>
        <Soft>{body}</Soft>
        <a className="btn h-auto min-h-11 py-1.5" href="/">
          {t("backToApp")}
        </a>
      </Card>
    </Center>
  );
}
