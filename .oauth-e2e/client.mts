// Client OAuth chuẩn MCP (SDK chính thức, như ChatGPT / Claude web làm): dò -> đăng ký -> xin quyền -> (người dùng Cho phép)
// -> đổi mã -> gọi MCP thật ở /mcp-oauth. Kiểm thêm: /mcp không khai báo OAuth, token OAuth không dùng ở /mcp.
import assert from "node:assert/strict";
import { auth, discoverOAuthProtectedResourceMetadata, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { OAuthClientInformationFull, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";

const BASE = "http://127.0.0.1:3399";
const SERVER = `${BASE}/mcp-oauth`;
let info: OAuthClientInformationFull | undefined;
let tokens: OAuthTokens | undefined;
let verifier = "";
let authorizeUrl: URL | undefined;
const provider: OAuthClientProvider = {
  redirectUrl: "https://chatgpt.com/connector_platform_oauth_redirect",
  clientMetadata: { client_name: "ChatGPT", redirect_uris: ["https://chatgpt.com/connector_platform_oauth_redirect"], token_endpoint_auth_method: "none", grant_types: ["authorization_code"], response_types: ["code"] },
  clientInformation: () => info,
  saveClientInformation: (i) => void (info = i),
  tokens: () => tokens,
  saveTokens: (t) => void (tokens = t),
  redirectToAuthorization: (u) => void (authorizeUrl = u),
  saveCodeVerifier: (v) => void (verifier = v),
  codeVerifier: () => verifier,
};

const step = (s: string) => console.log(`✓ ${s}`);

// 1. Dò + đăng ký + tạo địa chỉ xin quyền
assert.equal(await auth(provider, { serverUrl: SERVER }), "REDIRECT");
assert.match(info!.client_id, /^zc_/);
assert.equal(authorizeUrl!.origin + authorizeUrl!.pathname, `${BASE}/oauth/authorize`);
assert.equal(authorizeUrl!.searchParams.get("code_challenge_method"), "S256");
step(`SDK dò được máy chủ OAuth, đăng ký (client_id ${info!.client_id.slice(0, 12)}…), resource=${authorizeUrl!.searchParams.get("resource")}`);

// 2. Người dùng: đăng nhập (dev) rồi bấm Cho phép, hạn 90 ngày
const login = await fetch(`${BASE}/auth/dev?email=loi@pebsteel.com.vn`, { redirect: "manual" });
const cookie = login.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const az = await fetch(authorizeUrl!, { redirect: "manual", headers: { cookie } });
const consentUrl = new URL(az.headers.get("location")!, BASE);
assert.equal(consentUrl.pathname, "/gw/oauth/consent");
const page = (await (await fetch(`${BASE}/gw/api/oauth/consent?r=${encodeURIComponent(consentUrl.searchParams.get("r")!)}`, { headers: { cookie } })).json()) as Record<string, unknown>;
step(`Trang đồng ý: ${JSON.stringify(page.app)} · nick ${JSON.stringify(page.nick)}`);
const answer = (await (
  await fetch(`${BASE}/gw/api/oauth/consent`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ r: consentUrl.searchParams.get("r"), allow: true, days: 90 }),
  })
).json()) as { redirect: string; tokenName: string };
const code = new URL(answer.redirect).searchParams.get("code")!;
step(`Cho phép -> quay về ${new URL(answer.redirect).host} kèm code, tên kết nối "${answer.tokenName}"`);

// 3. Đổi mã lấy token, gọi MCP thật
assert.equal(await auth(provider, { serverUrl: SERVER, authorizationCode: code }), "AUTHORIZED");
assert.match(tokens!.access_token, /^zmcp_u1_/);
step(`Đổi mã: token ${tokens!.access_token.slice(0, 12)}…, expires_in ${tokens!.expires_in}`);
const client = new Client({ name: "e2e", version: "0" });
await client.connect(new StreamableHTTPClientTransport(new URL(SERVER), { authProvider: provider }));
const names = (await client.listTools()).tools.map((t) => t.name);
assert.ok(names.includes("list_threads"));
step(`MCP qua /mcp-oauth: ${names.length} tool`);
await client.close();

// 4. /mcp giữ nguyên (Claude Desktop vẫn API key): không có authorization_servers; token OAuth bị từ chối ở /mcp
const prm = await discoverOAuthProtectedResourceMetadata(`${BASE}/mcp`);
assert.equal(prm.authorization_servers, undefined);
assert.equal((await fetch(`${BASE}/.well-known/oauth-authorization-server`)).status, 404);
const wrong = await fetch(`${BASE}/mcp`, {
  method: "POST",
  headers: { authorization: `Bearer ${tokens!.access_token}`, "content-type": "application/json", accept: "application/json, text/event-stream" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
});
assert.equal(wrong.status, 401);
step(`/mcp: mô tả không có OAuth, gốc .well-known/oauth-authorization-server 404, token OAuth bị từ chối (${(await wrong.json() as { error: string }).error})`);

// 5. Token hiện trong Cài đặt với kiểu OAuth
const list = (await (await fetch(`${BASE}/api/mcp/tokens`, { headers: { cookie } })).json()) as { tokens: Array<{ name: string; client: string | null }> };
step(`Cài đặt › token: ${JSON.stringify(list.tokens)}`);
console.log("ĐẠT");
