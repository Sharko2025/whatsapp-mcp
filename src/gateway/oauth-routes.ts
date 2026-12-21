import type { DatabaseSync } from "node:sqlite";
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import type { Logger } from "pino";
import type { InstanceCall } from "./gateway-app.js";
import type { GatewayEnv } from "./gateway-env.js";
import { getUser, log, oauthEnabled, type GatewayUser } from "./gateway-store.js";
import { logEvent } from "./i18n/log-catalog.js";
import { reqT, type ServerKey } from "./i18n/server-catalog.js";
import {
  appIdentity,
  authorizationServerMetadata,
  clientSecretFor,
  OAUTH_ISSUER_PATH,
  OAUTH_SCOPE,
  pkceMatches,
  protectedResourceMetadata,
  readConsent,
  registerClient,
  signConsent,
  uniqueTokenName,
  type ClientResolver,
  type CodeStore,
} from "./oauth-provider.js";

/** Hạn dùng chọn được ở trang đồng ý: như token tự tạo (0 = không hết hạn) */
export const OAUTH_LIFETIMES_DAYS = [30, 90, 180, 365, 0] as const;
export const OAUTH_DEFAULT_DAYS = 90;

/** Lý do trang "Không thể kết nối" (trang gateway hiện song ngữ theo mã này) */
export type OAuthErrorReason = "disabled" | "client" | "redirect" | "expired";

export type OAuthDeps = {
  env: GatewayEnv;
  db: DatabaseSync;
  session: (c: Context) => { e: string; n: string } | null;
  instanceCall: InstanceCall;
  clients: ClientResolver;
  codes: CodeStore;
  log?: Logger;
};

type ConsentInfo = {
  app: { name: string; host: string };
  email: string;
  name: string;
  nick: { name: string | null; readOnly: boolean } | null;
  lifetimesDays: number[];
  defaultDays: number;
};
export type { ConsentInfo };

const hostOf = (uri: string | undefined) => {
  try {
    return uri ? new URL(uri).hostname.toLowerCase() : null;
  } catch {
    return null;
  }
};
const withQuery = (uri: string, q: Record<string, string | null | undefined>) => {
  const u = new URL(uri);
  for (const [k, v] of Object.entries(q)) if (v != null) u.searchParams.set(k, v);
  return u.toString();
};

/**
 * Đường công khai (KHÔNG giới hạn IP: ChatGPT gọi từ máy chủ của họ): mô tả tài nguyên + máy chủ cấp quyền, đăng ký ứng
 * dụng, đổi mã lấy token. Trang cấp quyền (/oauth/authorize) và trang đồng ý thì ở sau chốt IP văn phòng.
 */
export function oauthPublicRoutes(d: OAuthDeps): Hono {
  const { env, db } = d;
  const app = new Hono();
  const open = cors({ origin: "*", allowMethods: ["GET", "POST", "OPTIONS"], allowHeaders: ["content-type", "authorization", "mcp-protocol-version"], maxAge: 600 });
  const off = (c: Context) => c.json({ error: reqT(c).t("oauthOff") }, 404);
  /** Lỗi OAuth chuẩn (mã error giữ nguyên); error_description theo ngôn ngữ của yêu cầu (máy chủ ứng dụng AI: tiếng Anh) */
  const oauthError = (c: Context, error: string, description: ServerKey, status: 400 | 401 = 400) =>
    c.json({ error, error_description: reqT(c).td(description) }, status, { "cache-control": "no-store" });

  app.use("/.well-known/*", open);
  app.use(`${OAUTH_ISSUER_PATH}/token`, open);
  app.use(`${OAUTH_ISSUER_PATH}/register`, open);
  app.use(`${OAUTH_ISSUER_PATH}/.well-known/*`, open);

  app.get("/.well-known/oauth-protected-resource/mcp-oauth", (c) =>
    oauthEnabled(db) ? c.json(protectedResourceMetadata(env.PUBLIC_URL, env.MCP_RESOURCE_NAME)) : off(c),
  );
  const asMeta = (c: Context) => (oauthEnabled(db) ? c.json(authorizationServerMetadata(env.PUBLIC_URL)) : off(c));
  // RFC 8414 (issuer có đường dẫn /oauth) + OpenID: các chỗ ứng dụng MCP dò. Ở gốc thì KHÔNG (để /mcp không thành OAuth)
  app.get(`/.well-known/oauth-authorization-server${OAUTH_ISSUER_PATH}`, asMeta);
  app.get(`/.well-known/openid-configuration${OAUTH_ISSUER_PATH}`, asMeta);
  app.get(`${OAUTH_ISSUER_PATH}/.well-known/oauth-authorization-server`, asMeta);
  app.get(`${OAUTH_ISSUER_PATH}/.well-known/openid-configuration`, asMeta);

  /** Chặn đăng ký lạ: ghi nhật ký tối đa 1 lần / giờ / tên miền (không để ai làm đầy nhật ký) */
  const seenBad = new Map<string, number>();
  app.post(`${OAUTH_ISSUER_PATH}/register`, async (c) => {
    if (!oauthEnabled(db)) return off(c);
    const meta = await c.req.json().catch(() => null);
    const r = registerClient(env.SESSION_SECRET, meta, env.OAUTH_ALLOWED_HOSTS);
    if (!r.ok) {
      const key = r.badHost ?? "?";
      if (r.error === "invalid_redirect_uri" && (seenBad.get(key) ?? 0) < Date.now() - 3_600_000) {
        if (seenBad.size > 500) seenBad.clear();
        seenBad.set(key, Date.now());
        log(db, "oauth", null, logEvent("oauthRegisterBlocked", { host: key.slice(0, 80) }));
      }
      return oauthError(c, r.error, r.description);
    }
    return c.json(r.body, 201, { "cache-control": "no-store" });
  });

  app.post(`${OAUTH_ISSUER_PATH}/token`, async (c) => {
    if (!oauthEnabled(db)) return oauthError(c, "invalid_grant", "oauthOff");
    const type = (c.req.header("content-type") ?? "").toLowerCase();
    const raw = type.includes("application/json")
      ? ((await c.req.json().catch(() => ({}))) as Record<string, unknown>)
      : Object.fromEntries(new URLSearchParams(await c.req.text().catch(() => "")));
    const p = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string) : undefined);
    if (p("grant_type") !== "authorization_code") return oauthError(c, "unsupported_grant_type", "oauthOnlyAuthorizationCode");

    // Xác thực ứng dụng: client_id trong thân hoặc header Basic (kèm client_secret nếu lúc đăng ký xin có)
    const basic = /^Basic\s+(\S+)$/i.exec(c.req.header("authorization") ?? "")?.[1];
    let basicId: string | undefined;
    let basicSecret: string | undefined;
    if (basic) {
      const [id, secret] = Buffer.from(basic, "base64").toString("utf8").split(":");
      basicId = id ? decodeURIComponent(id) : undefined;
      basicSecret = secret !== undefined ? decodeURIComponent(secret) : undefined;
    }
    const clientId = p("client_id") ?? basicId;
    const client = await d.clients.resolve(clientId);
    if (!client) return oauthError(c, "invalid_client", "oauthInvalidClient", 401);
    if (client.authMethod !== "none") {
      const secret = p("client_secret") ?? basicSecret;
      if (secret !== clientSecretFor(env.SESSION_SECRET, client.clientId)) return oauthError(c, "invalid_client", "oauthBadClientSecret", 401);
    }

    const grant = d.codes.take(p("code"));
    if (!grant || grant.clientId !== client.clientId) return oauthError(c, "invalid_grant", "oauthBadCode");
    if (p("redirect_uri") !== undefined && p("redirect_uri") !== grant.redirectUri) return oauthError(c, "invalid_grant", "oauthRedirectMismatch");
    if (!pkceMatches(p("code_verifier"), grant.challenge)) return oauthError(c, "invalid_grant", "oauthPkceMismatch");
    const user = getUser(db, grant.email);
    if (!user || user.status !== "active") return oauthError(c, "invalid_grant", "oauthAccountInactive");

    let token: string;
    try {
      token = (
        await d.instanceCall<{ token: string }>(user, "/api/mcp/tokens", {
          method: "POST",
          body: { name: grant.tokenName, days: grant.days, client: grant.appHost },
        })
      ).token;
    } catch (err) {
      d.log?.warn({ err, instance: user.instanceId }, "Không tạo được token OAuth");
      return oauthError(c, "invalid_grant", "oauthTokenFailed");
    }
    const linked = { name: grant.tokenName, host: grant.appHost };
    log(db, "oauth", user.email, grant.days === 0 ? logEvent("oauthLinkedNoExpiry", linked) : logEvent("oauthLinkedDays", { ...linked, days: grant.days }));
    return c.json(
      { access_token: token, token_type: "Bearer", scope: OAUTH_SCOPE, ...(grant.days > 0 ? { expires_in: grant.days * 86_400 } : {}) },
      200,
      { "cache-control": "no-store", pragma: "no-cache" },
    );
  });
  return app;
}

/**
 * /oauth/authorize (sau chốt IP văn phòng): kiểm ứng dụng + địa chỉ trả về, bắt đăng nhập Google, rồi mở trang đồng ý.
 * Ứng dụng / địa chỉ trả về không hợp lệ thì hiện trang lỗi, KHÔNG chuyển đi đâu (chống mượn trang để chuyển hướng).
 */
export function oauthAuthorizeRoute(d: OAuthDeps): Hono {
  const { env, db } = d;
  const app = new Hono();
  const issuer = `${env.PUBLIC_URL}${OAUTH_ISSUER_PATH}`;
  const errorPage = (c: Context, reason: OAuthErrorReason, host?: string | null) =>
    c.redirect(`/gw/oauth/error?reason=${reason}${host ? `&host=${encodeURIComponent(host)}` : ""}`);

  app.get(`${OAUTH_ISSUER_PATH}/authorize`, async (c) => {
    if (!oauthEnabled(db)) return errorPage(c, "disabled");
    const q = (k: string) => c.req.query(k);
    const client = await d.clients.resolve(q("client_id"));
    if (!client) {
      log(db, "oauth", d.session(c)?.e ?? null, logEvent("oauthAuthorizeBadClient"));
      return errorPage(c, "client");
    }
    const redirectUri = q("redirect_uri") ?? (client.redirectUris.length === 1 ? client.redirectUris[0] : undefined);
    if (!redirectUri || !client.redirectUris.includes(redirectUri)) {
      const host = hostOf(redirectUri);
      log(db, "oauth", d.session(c)?.e ?? null, logEvent("oauthAuthorizeBadRedirect", { host: host ?? "?" }));
      return errorPage(c, "redirect", host);
    }
    // Từ đây địa chỉ trả về đã tin được: lỗi thì trả về ứng dụng theo chuẩn
    const back = (error: string, description: ServerKey) =>
      c.redirect(withQuery(redirectUri, { error, error_description: reqT(c).td(description), state: q("state"), iss: issuer }));
    if (q("response_type") !== "code") return back("unsupported_response_type", "oauthOnlyResponseTypeCodeParam");
    const challenge = q("code_challenge");
    if (!challenge || !/^[A-Za-z0-9_-]{43}$/.test(challenge) || q("code_challenge_method") !== "S256") {
      return back("invalid_request", "oauthPkceRequired");
    }
    const resource = q("resource");
    if (resource && resource.replace(/\/+$/, "") !== `${env.PUBLIC_URL}/mcp-oauth`) return back("invalid_target", "oauthOnlyMcpOauth");

    const s = d.session(c);
    const here = `${c.req.path}?${new URL(c.req.url).searchParams.toString()}`;
    if (!s) return c.redirect(`/gw/login?next=${encodeURIComponent(here)}`);
    const user = getUser(db, s.e);
    const ident = appIdentity(hostOf(redirectUri) ?? "?");
    if (!user || user.status !== "active") return c.redirect(`/gw/?app=${encodeURIComponent(ident.name)}`);
    const r = signConsent(env.SESSION_SECRET, { e: s.e, c: client.clientId, ru: redirectUri, cc: challenge, st: q("state") ?? null, an: ident.name, ah: ident.host });
    return c.redirect(`/gw/oauth/consent?r=${encodeURIComponent(r)}`);
  });
  return app;
}

/** API của trang đồng ý (/gw/api/oauth/*): cần đăng nhập Google, cùng người đã mở trang cấp quyền */
export function oauthGwRoutes(d: OAuthDeps): Hono {
  const { env, db } = d;
  const app = new Hono();
  const issuer = `${env.PUBLIC_URL}${OAUTH_ISSUER_PATH}`;

  /** Trang Cài đặt của container hỏi: có bật OAuth không, địa chỉ nào */
  app.get("/info", (c) => c.json({ enabled: oauthEnabled(db), url: `${env.PUBLIC_URL}/mcp-oauth` }));

  const pending = (c: Context, raw: unknown) => {
    const s = d.session(c);
    const { t } = reqT(c);
    if (!s) return { error: c.json({ error: t("notSignedIn") }, 401) } as const;
    const p = readConsent(env.SESSION_SECRET, typeof raw === "string" ? raw : undefined);
    if (!p || p.e !== s.e.toLowerCase()) return { error: c.json({ error: t("consentExpired"), reason: "expired" }, 400) } as const;
    if (!oauthEnabled(db)) return { error: c.json({ error: t("oauthOff"), reason: "disabled" }, 400) } as const;
    const user = getUser(db, s.e);
    if (!user || user.status !== "active") return { error: c.json({ error: t("consentNoAccount") }, 403) } as const;
    return { s, p, user } as const;
  };

  app.get("/consent", async (c) => {
    const r = pending(c, c.req.query("r"));
    if ("error" in r) return r.error;
    let nick: ConsentInfo["nick"] = null;
    try {
      const session = await d.instanceCall<{ account: { displayName: string | null; readOnly: boolean } | null }>(r.user, "/api/session");
      nick = session.account ? { name: session.account.displayName, readOnly: session.account.readOnly } : null;
    } catch {
      nick = null;
    }
    return c.json({
      app: { name: r.p.an, host: r.p.ah },
      email: r.s.e,
      name: r.s.n,
      nick,
      lifetimesDays: [...OAUTH_LIFETIMES_DAYS],
      defaultDays: OAUTH_DEFAULT_DAYS,
    } satisfies ConsentInfo);
  });

  app.post("/consent", async (c) => {
    const b = ((await c.req.json().catch(() => ({}))) ?? {}) as { r?: unknown; allow?: unknown; days?: unknown };
    const r = pending(c, b.r);
    if ("error" in r) return r.error;
    const { p, user } = r;
    const baseName = `${p.an} web`;
    if (b.allow !== true) {
      log(db, "oauth", user.email, logEvent("oauthDenied", { name: baseName, host: p.ah }));
      return c.json({ redirect: withQuery(p.ru, { error: "access_denied", error_description: reqT(c).t("oauthUserDenied"), state: p.st, iss: issuer }) });
    }
    const d0 = typeof b.days === "number" ? b.days : NaN;
    if (!(OAUTH_LIFETIMES_DAYS as readonly number[]).includes(d0)) return c.json({ error: reqT(c).t("consentBadLifetime") }, 400);
    const tokenName = uniqueTokenName(baseName, await existingTokenNames(d, user));
    const code = d.codes.issue({
      email: user.email,
      clientId: p.c,
      redirectUri: p.ru,
      challenge: p.cc,
      days: d0,
      tokenName,
      appHost: p.ah,
      appName: p.an,
    });
    return c.json({
      redirect: withQuery(p.ru, { code, state: p.st, iss: issuer }),
      tokenName,
      expiresAt: d0 === 0 ? null : new Date(Date.now() + d0 * 86_400_000).toISOString(),
    });
  });
  return app;
}

async function existingTokenNames(d: OAuthDeps, user: GatewayUser): Promise<string[]> {
  try {
    return (await d.instanceCall<{ tokens: Array<{ name: string }> }>(user, "/api/mcp/tokens")).tokens.map((t) => t.name);
  } catch {
    return [];
  }
}
