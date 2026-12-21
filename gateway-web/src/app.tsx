import { useEffect, useState } from "react";
import { AdminPage } from "./admin-page";
import { api, type DeniedReason, type Me } from "./api";
import { useAccessT, useCommonT } from "./i18n";
import { OAuthConsentPage, OAuthErrorPage, oauthAppFromNext } from "./oauth-pages";
import { BrandSplit, BrandTitle, Card, Center, ErrorText, GoogleMark, Logo, NoteBox, SignOut, Soft, Title } from "./ui";

/**
 * Trang của gateway (đăng nhập Google), theo mockup: Đăng nhập bằng Google · Không có quyền · Chưa có tài khoản (gửi yêu cầu) · Đang tạm
 * dừng · Quản trị (/admin). Đường dẫn: /gw/login, /gw/denied, /gw/ (trạng thái tài khoản), /admin.
 * Chữ theo ngôn ngữ đang chọn (tiếng Anh mặc định; nút "English | Tiếng Việt" ở góc trên phải).
 */
export function App() {
  const common = useCommonT();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = () =>
    api
      .me()
      .then(setMe)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : common.t("error")));
  useEffect(() => void reload(), []);

  const path = window.location.pathname;
  if (path.startsWith("/gw/oauth/error")) return <OAuthErrorPage />;
  if (error) return <Center><Card><ErrorText>{error}</ErrorText></Card></Center>;
  if (!me) return <Center><p className="text-[14px] text-ink-soft">{common.t("loading")}</p></Center>;
  if (path.startsWith("/admin")) {
    if (!me.signedIn) return <SignIn next="/admin" />;
    if (!me.isAdmin) return <AdminsOnly email={me.email} />;
    return <AdminPage me={me.email} />;
  }
  if (path.startsWith("/gw/oauth/consent")) {
    if (!me.signedIn) return <SignIn next={`${path}${window.location.search}`} />;
    return <OAuthConsentPage email={me.email} />;
  }
  if (!me.signedIn) {
    if (path.startsWith("/gw/denied") && me.flash) return <Denied reason={me.flash.reason} email={me.flash.email} />;
    return <SignIn next={new URLSearchParams(window.location.search).get("next") ?? "/"} />;
  }
  if (me.account?.status === "active") {
    window.location.replace("/");
    return null;
  }
  return <AccountState me={me} onChange={() => void reload()} />;
}

function AdminsOnly({ email }: { email: string }) {
  const { t, tr } = useAccessT();
  return (
    <Center>
      <Card>
        <Logo />
        <Title>{t("adminsOnlyTitle")}</Title>
        <Soft>{tr("adminsOnlyBody", { email: <b className="text-ink">{email}</b> })}</Soft>
        <a className="btn h-auto min-h-11 py-1.5" href="/">
          {t("backToApp")}
        </a>
      </Card>
    </Center>
  );
}

/**
 * Trang đăng nhập (theo trang đăng nhập helpdesk.pebsteel.com, chỉ giữ Google, bỏ đăng nhập bằng mã email/OTP).
 * Đến từ luồng OAuth (ChatGPT / Claude xin kết nối) thì ghi rõ ứng dụng nào và bước 1/2.
 */
function SignIn({ next }: { next: string }) {
  const { t, tr } = useAccessT();
  const app = oauthAppFromNext(next);
  return (
    <BrandSplit>
      {app && (
        <p className="m-0 rounded-lg bg-brand-50 px-3 py-2 text-[13px] text-ink">
          {tr("oauthRequesting", { app: <b>{app.name}</b>, host: <b>{app.host}</b> })}
        </p>
      )}
      <div>
        <BrandTitle>WhatsApp MCP</BrandTitle>
        <p className="m-0 mt-2 text-[15px] leading-relaxed text-ink-soft">{app ? t("signInToConnect", { app: app.name }) : t("signInLead")}</p>
      </div>
      <a className="pill pill-g" href={`/auth/login?next=${encodeURIComponent(next)}`}>
        <GoogleMark />
        <span>{t("continueWithGoogle")}</span>
      </a>
      {app && <p className="m-0 text-[12px] text-ink-soft">{t("oauthSteps")}</p>}
      <NoteBox>{t("signInNote")}</NoteBox>
    </BrandSplit>
  );
}

const DENIED: Record<DeniedReason, "deniedDomain" | "deniedExpired" | "deniedCancelled" | "deniedExchange" | "deniedInvalid"> = {
  domain: "deniedDomain",
  expired: "deniedExpired",
  cancelled: "deniedCancelled",
  exchange: "deniedExchange",
  invalid: "deniedInvalid",
};

function Denied({ reason, email }: { reason: DeniedReason; email: string | null }) {
  const { t, tr } = useAccessT();
  const key = DENIED[reason] ?? "deniedInvalid";
  return (
    <BrandSplit>
      <BrandTitle>{t("deniedTitle")}</BrandTitle>
      <Soft>{tr(key, { email: <b className="text-ink">{email}</b> })}</Soft>
      <a className="pill pill-g" href="/auth/login">
        <GoogleMark />
        <span>{t("useAnotherAccount")}</span>
      </a>
    </BrandSplit>
  );
}

/** Lý do từ chối do admin nhập; trống / mặc định cũ "Không ghi lý do" thì hiện theo ngôn ngữ người xem */
const NO_REASON_STORED = "Không ghi lý do";

function AccountState({ me, onChange }: { me: Extract<Me, { signedIn: true }>; onChange: () => void }) {
  const { t, tr, fmt } = useAccessT();
  const common = useCommonT();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api.requestAccount(note);
      onChange();
    } catch (e) {
      setErr(e instanceof Error ? e.message : common.t("error"));
    } finally {
      setBusy(false);
    }
  };
  const who = <b className="text-ink">{me.email}</b>;
  /** Đến từ luồng OAuth (ChatGPT web xin kết nối) */
  const forApp = new URLSearchParams(window.location.search).get("app");

  if (me.account?.status === "paused") {
    return (
      <BrandSplit>
        <BrandTitle>{t("pausedTitle")}</BrandTitle>
        <Soft>{tr("pausedBody", { email: who })}</Soft>
        <SignOut />
      </BrandSplit>
    );
  }
  const req = me.request;
  if (req?.status === "pending") {
    return (
      <BrandSplit>
        <BrandTitle>{t("pendingTitle")}</BrandTitle>
        <Soft>{tr("pendingBody", { email: who, time: fmt.dateTime(req.createdAt) })}</Soft>
        <button type="button" className="btn h-auto min-h-11 py-1.5" onClick={onChange}>
          {t("reload")}
        </button>
        <SignOut />
      </BrandSplit>
    );
  }
  const reason = req?.reason && req.reason !== NO_REASON_STORED ? req.reason : t("noReasonGiven");
  return (
    <BrandSplit>
      <BrandTitle>{t("noAccountTitle")}</BrandTitle>
      {req?.status === "rejected" ? (
        <p className="m-0 rounded-lg bg-brand-100 px-3 py-2 text-left text-[13px] text-ink">
          <span aria-hidden="true">▲ </span>
          {t("previousDeclined", { reason })}
        </p>
      ) : null}
      <Soft>{forApp ? tr("noAccountForApp", { app: forApp, email: who }) : tr("noAccountBody", { email: who })}</Soft>
      <label className="sr-only" htmlFor="note">
        {t("noteLabel")}
      </label>
      <textarea
        id="note"
        rows={3}
        maxLength={300}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={t("notePlaceholder")}
        className="input h-auto resize-none py-2 text-left"
      />
      {err && <ErrorText>{err}</ErrorText>}
      <button type="button" className="pill" disabled={busy} onClick={() => void send()}>
        {busy ? t("sending") : t("requestAccount")}
      </button>
      <SignOut />
    </BrandSplit>
  );
}
