import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import type { McpCallItem, McpInfoResponse, McpTokenItem } from "../../archive-api-types";
import { api, errorText } from "../../dashboard-api-client";
import { useArchiveTimeZone, useDashboardShell } from "../../layout/dashboard-shell-context";
import { useConfirmDialog } from "../../shared/confirm-dialog";
import { IconWarning } from "../../shared/dashboard-icons";
import { formatDateTime } from "../../shared/format-archive-time";
import { btnClass, ErrorNote, LoadingText } from "../../shared/ui-bits";
import { useSettingsMcpT } from "../../i18n/settingsMcp.catalog";
import { MCP_CLIENTS, mcpClientSnippet, type McpClientId } from "./mcp-client-snippets";

const OUTCOME = {
  ok: { label: "outcomeOk", cls: "bg-brand-50 text-ink" },
  tool_error: { label: "outcomeToolError", cls: "bg-brand-100 text-ink" },
  rate_limited: { label: "outcomeRateLimited", cls: "bg-brand-100 text-ink" },
  unauthorized: { label: "outcomeUnauthorized", cls: "bg-brand-100 text-ink" },
  blocked: { label: "outcomeBlocked", cls: "bg-brand-100 text-ink" },
  error: { label: "outcomeError", cls: "bg-brand-100 text-ink" },
} as const satisfies Record<McpCallItem["outcome"], { label: string; cls: string }>;

/** Màu của hai cách kết nối (chỉ tông xanh Pebsteel, phân biệt bằng độ sáng + số ①②): ① OAuth tint đậm, ② Token tint nhạt; off = IT đang tắt */
const TONE = {
  oauth: {
    border: "border-brand-500",
    head: "border-brand-200 bg-brand-100",
    card: "bg-brand-100",
    dot: "bg-[#0031A7]",
    chip: "bg-brand-200 text-ink",
    text: "text-brand-700",
  },
  token: {
    border: "border-brand-200 dark:border-brand-500/30",
    head: "border-brand-100 bg-brand-50 dark:border-brand-500/20 dark:bg-brand-500/10",
    card: "bg-brand-50 dark:bg-brand-500/10",
    dot: "bg-[#4C6FC1]",
    chip: "bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-200",
    text: "text-brand-700 dark:text-brand-200",
  },
  off: {
    border: "border-line",
    head: "border-line bg-tile",
    card: "bg-tile",
    dot: "bg-[#6B6662]",
    chip: "bg-tile text-ink-soft",
    text: "text-ink-soft",
  },
} as const;
type Tone = keyof typeof TONE;

const TOKEN_APPS = ["Claude Desktop", "ChatGPT Desktop", "Claude Code", "Gemini CLI", "Antigravity"];

const copy = (text: string) => navigator.clipboard?.writeText(text).catch(() => undefined);

/**
 * Cài đặt › Kết nối AI (MCP), theo mockup đã duyệt: hai cách kết nối tách hẳn nhau.
 * - ① Đăng nhập (OAuth) cho ChatGPT web: địa chỉ /mcp-oauth, các bước trong ChatGPT, bảng kết nối (không có nút tạo: kết
 *   nối do ChatGPT tạo khi người dùng bấm Cho phép). Chỉ có khi chạy sau gateway; IT tắt thì phần này mờ đi.
 * - ② Token cho app trên máy / dòng lệnh: địa chỉ /mcp, tạo token (hiện MỘT lần kèm hướng dẫn từng app), bảng token.
 * - Nhật ký gọi dùng chung, lọc theo ① / ②. Quyền gửi theo nick (Chỉ đọc / Mở gửi tin), áp cho cả hai.
 */
export function McpConnectionSection() {
  const tz = useArchiveTimeZone();
  const { openSettings } = useDashboardShell();
  const { t, tr, tp } = useSettingsMcpT();
  const { confirm, confirmDialog } = useConfirmDialog();
  const [info, setInfo] = useState<McpInfoResponse | null>(null);
  const [tokens, setTokens] = useState<McpTokenItem[]>([]);
  const [calls, setCalls] = useState<McpCallItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ token: string; name: string } | null>(null);
  const [oauth, setOauth] = useState<{ enabled: boolean; url: string } | null>(null);
  const oauthRef = useRef<HTMLElement>(null);
  const tokenRef = useRef<HTMLElement>(null);

  const load = useCallback(() => {
    setError(null);
    Promise.all([api.mcpInfo(), api.mcpTokens(), api.mcpCalls(), api.oauthInfo()])
      .then(([i, t, c, o]) => {
        setInfo(i);
        setTokens(t.tokens);
        setCalls(c.calls);
        setOauth(o);
      })
      .catch((err: unknown) => setError(errorText(err)));
  }, []);
  useEffect(load, [load]);

  const revoke = async (tok: McpTokenItem) => {
    const ok = await confirm(
      tok.client
        ? {
            title: t("revokeConnectionTitle", { name: tok.name }),
            message: t("revokeConnectionMessage", { name: tok.name, client: tok.client }),
            confirmLabel: t("revoke"),
          }
        : {
            title: t("revokeTokenTitle", { name: tok.name }),
            message: t("revokeTokenMessage"),
            confirmLabel: t("revoke"),
          },
    );
    if (!ok) return;
    await api.mcpRevokeToken(tok.id).catch((err: unknown) => setError(errorText(err)));
    if (created?.name === tok.name) setCreated(null);
    load();
  };

  const oauthTokens = tokens.filter((tok) => tok.client);
  const plainTokens = tokens.filter((tok) => !tok.client);
  /** Chạy sau gateway (có OAuth) thì hiện đủ hai cách; chạy riêng trên máy chỉ có token */
  const twoWays = oauth !== null;
  const goTo = (ref: RefObject<HTMLElement | null>) => ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h2 className="text-[18px] font-bold text-ink">{t("title")}</h2>
        <p className="text-[13.5px] text-ink-soft">
          {t("intro")}
          {twoWays ? t("introTwoWays") : ""}
        </p>
      </div>
      {error && <ErrorNote message={error} onRetry={load} />}
      {!info && !error && <LoadingText />}
      {info && (
        <>
          {info.readOnly !== false && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3 text-[13.5px] text-ink">
              <IconWarning size={18} />
              <span className="min-w-0 flex-1">
                {info.readOnly === null
                  ? t("noNumber")
                  : tr("readOnlyBanner", {
                      readOnly: <b>{t("readOnly")}</b>,
                      who: twoWays ? tr("readOnlyBoth", { one: <N n={1} />, two: <N n={2} /> }) : t("readOnlyAllTokens"),
                    })}
              </span>
              <button type="button" onClick={() => openSettings("account")} className={btnClass("secondary", "sm")}>
                {t("openWhatsAppAccounts")}
              </button>
            </div>
          )}

          {oauth && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <WayCard
                  tone={oauth.enabled ? "oauth" : "off"}
                  num={1}
                  title={t("oauthWayTitle")}
                  count={oauth.enabled ? tp("connections", oauthTokens.length) : t("off")}
                  forWhom={t("oauthForWhom")}
                  desc={t("oauthDesc")}
                  onClick={() => goTo(oauthRef)}
                />
                <WayCard
                  tone="token"
                  num={2}
                  title={t("tokenWayTitle")}
                  count={tp("tokens", plainTokens.length)}
                  forWhom={t("tokenForWhom")}
                  desc={t("tokenDesc", { apps: TOKEN_APPS.join(", ") })}
                  onClick={() => goTo(tokenRef)}
                />
              </div>
              <p className="-mt-1 text-[12.5px] text-ink-soft">
                {tr("whichWay", { one: <N n={1} />, two: <N n={2} /> })}
              </p>
              <OAuthPart sectionRef={oauthRef} oauth={oauth} tokens={oauthTokens} tz={tz} onRevoke={(tok) => void revoke(tok)} onGoToken={() => goTo(tokenRef)} />
            </>
          )}

          <Part
            sectionRef={tokenRef}
            tone="token"
            num={twoWays ? 2 : null}
            title={t("tokenPartTitle")}
            chips={TOKEN_APPS}
            sub={t("tokenPartSub")}
          >
            {created && (
              <CreatedTokenCard url={info.url} token={created.token} name={created.name} pointToOauth={twoWays} onDone={() => setCreated(null)} />
            )}
            <AddressRow label={t("mcpAddress")} url={info.url} />
            <CreateTokenForm
              lifetimes={info.lifetimesDays}
              onCreated={(token, name) => {
                setCreated({ token, name });
                load();
              }}
              onError={setError}
            />
            <div className="space-y-1.5">
              <h4 className="text-[13.5px] font-bold text-ink">{t("tokensInUse", { count: plainTokens.length })}</h4>
              {plainTokens.length === 0 ? (
                <Empty title={t("noTokensTitle")} text={t("noTokensText")} />
              ) : (
                <TokenTable kind="token" rows={plainTokens} tz={tz} onRevoke={(tok) => void revoke(tok)} />
              )}
              <p className="text-[12.5px] text-ink-soft">{t("lostToken")}</p>
            </div>
          </Part>

          <CallLog calls={calls} tz={tz} filterable={twoWays} onRefresh={load} />
        </>
      )}
      {confirmDialog}
    </div>
  );
}

function WayCard(p: { tone: Tone; num: number; title: string; count: string; forWhom: string; desc: string; onClick: () => void }) {
  const { tr } = useSettingsMcpT();
  const t = TONE[p.tone];
  return (
    <button type="button" onClick={p.onClick} className={`flex flex-col gap-1.5 rounded-xl border p-4 text-left transition-colors ${t.border} ${t.card}`}>
      <span className="flex w-full items-center gap-2.5">
        <Dot tone={p.tone} num={p.num} />
        <b className="text-[15.5px] text-ink">{p.title}</b>
        <span className={`ml-auto text-[12.5px] font-bold ${t.text}`}>{p.count}</span>
      </span>
      <span className="text-[13.5px] font-bold text-ink">{p.forWhom}</span>
      <span className="text-[13px] leading-relaxed text-ink-soft">{p.desc}</span>
      <span className={`text-[13px] font-bold ${t.text}`}>
        {tr("seePart", { n: <N n={p.num} tone={p.tone} /> })}
      </span>
    </button>
  );
}

/** Số cách kết nối nhỏ, nằm trong dòng chữ (thay ký tự ① ②: nhiều font vẽ quá nhỏ) */
function N({ n, tone }: { n: number; tone?: Tone }) {
  const { t: tx } = useSettingsMcpT();
  const t = tone ?? (n === 1 ? "oauth" : "token");
  return (
    <span
      className={`inline-flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-full align-[-3px] text-[10.5px] font-bold leading-none text-white ${TONE[t].dot}`}
      aria-label={tx("wayLabel", { n })}
    >
      {n}
    </span>
  );
}

function Dot({ tone, num }: { tone: Tone; num: number }) {
  return (
    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[14px] font-bold text-white ${TONE[tone].dot}`} aria-hidden="true">
      {num}
    </span>
  );
}

function Part(p: {
  sectionRef?: RefObject<HTMLElement | null>;
  tone: Tone;
  num: number | null;
  title: string;
  chips: string[];
  sub: ReactNode;
  badge?: string;
  children: ReactNode;
}) {
  const t = TONE[p.tone];
  return (
    <section ref={p.sectionRef} className={`scroll-mt-4 overflow-hidden rounded-2xl border bg-surface ${t.border}`}>
      <div className={`flex flex-wrap items-center gap-2 border-b px-4 py-3 ${t.head}`}>
        {p.num !== null && <Dot tone={p.tone} num={p.num} />}
        <h3 className="text-[16px] font-bold text-ink">{p.title}</h3>
        {p.chips.map((c) => (
          <span key={c} className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${t.chip}`}>
            {c}
          </span>
        ))}
        {p.badge && <span className="ml-auto rounded-full bg-surface px-2.5 py-0.5 text-[12px] font-bold text-ink-soft">{p.badge}</span>}
        <p className="basis-full text-[13px] leading-relaxed text-ink-soft">{p.sub}</p>
      </div>
      <div className="space-y-4 p-4">{p.children}</div>
    </section>
  );
}

function OAuthPart(p: {
  sectionRef: RefObject<HTMLElement | null>;
  oauth: { enabled: boolean; url: string };
  tokens: McpTokenItem[];
  tz: string;
  onRevoke: (t: McpTokenItem) => void;
  onGoToken: () => void;
}) {
  const { t, tr } = useSettingsMcpT();
  const on = p.oauth.enabled;
  const steps: ReactNode[] = [t("oauthStep1"), tr("oauthStep2", { oauth: <b>OAuth</b> }), t("oauthStep3"), tr("oauthStep4", { allow: <b>{t("allow")}</b> })];
  return (
    <Part
      sectionRef={p.sectionRef}
      tone={on ? "oauth" : "off"}
      num={1}
      title={t("oauthPartTitle")}
      chips={["ChatGPT web"]}
      badge={on ? undefined : t("off")}
      sub={on ? t("oauthPartSubOn") : t("oauthPartSubOff")}
    >
      {on ? (
        <>
          <AddressRow label={t("oauthAddress")} url={p.oauth.url} />
          <div className="space-y-1.5">
            <h4 className="text-[13.5px] font-bold text-ink">{t("oauthStepsTitle")}</h4>
            <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((s, i) => (
                <li key={i} className="space-y-1 rounded-xl border border-line p-3">
                  <b className={`block text-[12.5px] ${TONE.oauth.text}`}>{t("step", { n: i + 1 })}</b>
                  <span className="block text-[13px] leading-snug text-ink">{s}</span>
                </li>
              ))}
            </ol>
          </div>
        </>
      ) : (
        <div className="space-y-2 text-[13.5px] leading-relaxed text-ink-soft">
          <p>{t("oauthOffBody")}</p>
          <p>{tr("oauthOffNeedNow", { two: <N n={2} /> })}</p>
          <button type="button" onClick={p.onGoToken} className={btnClass("secondary", "sm")}>
            {tr("goToToken", { two: <N n={2} /> })}
          </button>
        </div>
      )}
      {(on || p.tokens.length > 0) && (
        <div className={`space-y-1.5 ${on ? "" : "opacity-60"}`}>
          <h4 className="text-[13.5px] font-bold text-ink">{t("connectionsTitle", { count: p.tokens.length })}</h4>
          {p.tokens.length === 0 ? (
            <Empty title={t("noConnectionsTitle")} text={t("noConnectionsText")} />
          ) : (
            <TokenTable kind="oauth" rows={p.tokens} tz={p.tz} onRevoke={p.onRevoke} />
          )}
          {on && (
            <p className="text-[12.5px] text-ink-soft">{t("oauthExpiryNote")}</p>
          )}
        </div>
      )}
    </Part>
  );
}

function AddressRow({ label, url }: { label: string; url: string }) {
  const { t } = useSettingsMcpT();
  return (
    <div className="space-y-1.5">
      <h4 className="text-[13.5px] font-bold text-ink">{label}</h4>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-tile px-3 py-2 text-[13px] text-ink">{url}</code>
        <button type="button" onClick={() => void copy(url)} className={btnClass("secondary", "sm")}>
          {t("copy")}
        </button>
      </div>
    </div>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-line px-4 py-5 text-center">
      <p className="text-[14px] font-bold text-ink">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-[13px] leading-relaxed text-ink-soft">{text}</p>
    </div>
  );
}

function TokenTable({ kind, rows, tz, onRevoke }: { kind: "oauth" | "token"; rows: McpTokenItem[]; tz: string; onRevoke: (t: McpTokenItem) => void }) {
  const { t } = useSettingsMcpT();
  const th = "border-b border-line px-2.5 py-2 font-bold";
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[600px] border-collapse text-[13.5px]">
        <thead>
          <tr className="text-left text-[12px] text-ink-soft">
            <th scope="col" className={th}>
              {t("colName")}
            </th>
            <th scope="col" className={th}>
              {kind === "oauth" ? t("colApp") : t("colPrefix")}
            </th>
            <th scope="col" className={th}>
              {kind === "oauth" ? t("colLinkedAt") : t("colCreatedAt")}
            </th>
            <th scope="col" className={th}>
              {t("colExpires")}
            </th>
            <th scope="col" className={th}>
              {t("colLastUsed")}
            </th>
            <th scope="col" className={th}>
              <span className="sr-only">{t("colActions")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((tok) => (
            <tr key={tok.id} className="border-b border-line/60 last:border-b-0">
              <td className="px-2.5 py-2.5 font-bold text-ink">{tok.name}</td>
              <td className="px-2.5 py-2.5">
                {kind === "oauth" ? (
                  <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-bold ${TONE.oauth.chip}`}>{tok.client}</span>
                ) : (
                  <span className="font-mono text-[12.5px] text-ink-soft">{tok.prefix}</span>
                )}
              </td>
              <td className="px-2.5 py-2.5 text-ink-soft">{formatDateTime(tok.createdAt, tz)}</td>
              <td className="px-2.5 py-2.5 text-ink-soft">{tok.expiresAt ? formatDateTime(tok.expiresAt, tz) : t("neverExpires")}</td>
              <td className="px-2.5 py-2.5 text-ink-soft">{tok.lastUsedAt ? formatDateTime(tok.lastUsedAt, tz) : t("neverUsed")}</td>
              <td className="px-2.5 py-2.5 text-right">
                <button type="button" onClick={() => onRevoke(tok)} className={btnClass("secondary", "sm")}>
                  {t("revoke")}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Via = "oauth" | "token";

function CallLog({ calls, tz, filterable, onRefresh }: { calls: McpCallItem[]; tz: string; filterable: boolean; onRefresh: () => void }) {
  const { t } = useSettingsMcpT();
  const [only, setOnly] = useState<Via | null>(null);
  const shown = only ? calls.filter((c) => c.via === only) : calls;
  const chip = (value: Via | null, label: ReactNode, cls: string) => (
    <button
      type="button"
      aria-pressed={only === value}
      onClick={() => setOnly(value)}
      className={`inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-[12.5px] font-bold ${only === value ? "bg-ink text-surface" : cls}`}
    >
      {label}
    </button>
  );
  return (
    <section className="gc-card p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h3 className="mr-auto text-[15px] font-bold text-ink">{t("callLogTitle")}</h3>
        {filterable && (
          <div role="group" aria-label={t("filterByWay")} className="flex gap-1.5">
            {chip(null, t("all"), "bg-tile text-ink")}
            {chip("oauth", <><N n={1} /> OAuth</>, TONE.oauth.chip)}
            {chip("token", <><N n={2} /> Token</>, TONE.token.chip)}
          </div>
        )}
        <button type="button" onClick={onRefresh} className={btnClass("secondary", "sm")}>
          {t("refresh")}
        </button>
      </div>
      {shown.length === 0 ? (
        <p className="py-3 text-[13.5px] text-ink-soft">{only ? t("noCallsThisWay") : t("noCalls")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-[13px]">
            <thead>
              <tr className="text-left text-[12px] text-ink-soft">
                {[t("colAt"), t("colConnection"), t("colTool"), t("colResult"), t("colIp")].map((h) => (
                  <th key={h} scope="col" className="border-b border-line px-2 py-2 font-bold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((c, i) => (
                <tr key={`${c.at}-${i}`} className="border-b border-line/60">
                  <td className="whitespace-nowrap px-2 py-2 text-ink-soft">{formatDateTime(c.at, tz)}</td>
                  <td className="px-2 py-2">
                    <span className="flex items-center gap-1.5">
                      {filterable && c.via && (
                        <span title={c.via === "oauth" ? t("viaOauth") : t("viaToken")} className="inline-flex">
                          <N n={c.via === "oauth" ? 1 : 2} />
                        </span>
                      )}
                      {c.tokenName ?? "—"}
                    </span>
                  </td>
                  <td className="px-2 py-2 font-mono text-[12.5px]">{c.tool ?? c.method}</td>
                  <td className="px-2 py-2">
                    <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-bold ${OUTCOME[c.outcome].cls}`}>
                      {t(OUTCOME[c.outcome].label)}
                    </span>
                  </td>
                  <td className="px-2 py-2 font-mono text-[12.5px] text-ink-soft">{c.ip ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[12.5px] text-ink-soft">{t("callLogNote")}</p>
    </section>
  );
}

function CreateTokenForm({
  lifetimes,
  onCreated,
  onError,
}: {
  lifetimes: number[];
  onCreated: (token: string, name: string) => void;
  onError: (message: string) => void;
}) {
  const { t, tp } = useSettingsMcpT();
  const [name, setName] = useState("");
  const [days, setDays] = useState(lifetimes.includes(90) ? 90 : (lifetimes[0] ?? 90));
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.mcpCreateToken(name, days);
      setName("");
      onCreated(r.token, r.item.name);
    } catch (err) {
      onError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-2 rounded-xl border border-line bg-tile/50 p-3">
      <h4 className="text-[13.5px] font-bold text-ink">{t("newToken")}</h4>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-[12px] text-ink-soft">
          {t("tokenName")}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder={t("tokenNamePlaceholder")}
            className="h-9 rounded-lg border border-line bg-surface px-3 text-[13.5px] text-ink outline-none focus:border-brand-500"
          />
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-ink-soft">
          {t("expiry")}
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="h-9 rounded-lg border border-line bg-surface px-2 text-[13.5px] text-ink outline-none focus:border-brand-500"
          >
            {lifetimes.map((d) => (
              <option key={d} value={d}>
                {d === 0 ? t("neverExpires") : d === 365 ? t("oneYear") : tp("days", d)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={busy || name.trim() === ""} className={btnClass("primary", "sm")}>
          {busy ? t("creating") : t("createToken")}
        </button>
      </div>
      {days === 0 && <p className="text-[12.5px] text-ink">{t("neverExpiresWarning")}</p>}
    </form>
  );
}

/** Token vừa tạo: hiện một lần, kèm hướng dẫn dán cho từng app */
function CreatedTokenCard({ url, token, name, pointToOauth, onDone }: { url: string; token: string; name: string; pointToOauth: boolean; onDone: () => void }) {
  const { t, tr } = useSettingsMcpT();
  const [client, setClient] = useState<McpClientId>("claude-ai");
  const current = MCP_CLIENTS.find((c) => c.id === client) ?? MCP_CLIENTS[0];
  const snippet = mcpClientSnippet(client, url, token);
  return (
    <div className="space-y-3 rounded-xl border-2 border-brand-500 p-4 ring-4 ring-brand-50 dark:ring-brand-500/15">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="mr-auto text-[15px] font-bold text-ink">{t("createdTitle", { name })}</h4>
        <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[12.5px] font-bold text-ink">
          {t("shownOnce")}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-ink px-3 py-2 text-[12.5px] text-surface">{token}</code>
        <button type="button" onClick={() => void copy(token)} className={btnClass("primary", "sm")}>
          {t("copyToken")}
        </button>
      </div>
      <div className="space-y-1.5">
        <p className="text-[13px] font-bold text-ink">{t("pasteWhere")}</p>
        <div role="tablist" aria-label={t("appsUsingToken")} className="flex flex-wrap gap-1.5">
          {MCP_CLIENTS.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={c.id === client}
              onClick={() => setClient(c.id)}
              className={c.id === client ? btnClass("primary", "sm") : btnClass("secondary", "sm")}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
      <p className="whitespace-pre-line text-[12.5px] leading-relaxed text-ink-soft">{t(current.hint)}</p>
      <div className="relative">
        <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-line bg-tile p-3 pr-20 text-[12.5px] leading-relaxed text-ink">{snippet}</pre>
        <button type="button" onClick={() => void copy(snippet)} className={`absolute right-2 top-2 ${btnClass("secondary", "sm")}`}>
          {t("copy")}
        </button>
      </div>
      {pointToOauth && (
        <p className={`rounded-lg border px-3 py-2 text-[12.5px] ${TONE.oauth.border} ${TONE.oauth.card} ${TONE.oauth.text}`}>
          {tr("useOauthInstead", { one: <N n={1} /> })}
        </p>
      )}
      <div className="text-right">
        <button type="button" onClick={onDone} className={btnClass("secondary", "sm")}>
          {t("doneHide")}
        </button>
      </div>
    </div>
  );
}
