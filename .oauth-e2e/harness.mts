// Chạy thử OAuth trên máy: gateway thật (127.0.0.1:3399, IP văn phòng = 127.0.0.1) + container giả dùng ĐÚNG mã token/MCP
// của container thật (mcpHttpRoute + mcpTokenRoutes) trên kho trống. Đăng nhập: /auth/dev?email=... (DEV_LOGIN).
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { parseEnv } from "../src/config/env-schema.ts";
import { mcpHttpRoute } from "../src/mcp/http/mcp-http-route.ts";
import { openInstanceDb } from "../src/mcp/http/mcp-token-store.ts";
import { mcpTokenRoutes } from "../src/dashboard/routes/mcp-token-routes.ts";
import { openArchiveDatabase } from "../src/storage/open-archive-database.ts";
import { createGatewayApp } from "../src/gateway/gateway-app.ts";
import { parseGatewayEnv } from "../src/gateway/gateway-env.ts";
import { insertUser, openGatewayDb, seedOfficeIps } from "../src/gateway/gateway-store.ts";
import { encryptSecret } from "../src/gateway/signed-value.ts";

const PORT = 3399;
const KEY = "33".repeat(32);
const env = parseGatewayEnv({
  PUBLIC_URL: `http://127.0.0.1:${PORT}`,
  GOOGLE_CLIENT_ID: "x",
  GOOGLE_CLIENT_SECRET: "x",
  SESSION_SECRET: "11".repeat(32),
  PROVISIONER_SECRET: "22".repeat(32),
  OFFICE_IPS: "127.0.0.1/32",
  BOOTSTRAP_ADMINS: "loi@pebsteel.com.vn",
  DEV_LOGIN: "true",
  MCP_RESOURCE_METADATA: "true",
  OAUTH_ALLOWED_HOSTS: "chatgpt.com,openai.com,claude.ai,claude.com",
});
const db = openGatewayDb(":memory:");
seedOfficeIps(db, env.officeIps);
insertUser(db, { email: "loi@pebsteel.com.vn", instanceId: "u1", secretBox: encryptSecret(KEY, "44".repeat(32)) });

// Container giả u1: mã token + MCP thật, kho Zalo trống, nick "Loi Nguyen" Mở gửi tin
const instanceDb = openInstanceDb(":memory:");
const container = new Hono();
container.route(
  "/",
  mcpHttpRoute({
    instanceDb,
    instanceId: "u1",
    toolContext: { db: openArchiveDatabase(":memory:"), env: parseEnv({}), mediaRoot: "/media", accountId: "test", readOnly: false },
    callsPerMinute: 60,
    clientIp: (c) => c.req.header("x-real-ip") ?? null,
  }),
);
container.get("/api/session", (c) => c.json({ account: { displayName: "Loi Nguyen", readOnly: false } }));
container.route("/api", mcpTokenRoutes({ instanceDb, instanceId: "u1", mcpUrl: `${env.PUBLIC_URL}/mcp`, activeReadOnly: () => false }));

const app = createGatewayApp({
  env,
  db,
  keyHex: KEY,
  provisioner: {} as never,
  sendMail: async () => {},
  instanceFetch: (async (url: string | URL, init?: RequestInit) => {
    const u = new URL(String(url));
    return container.fetch(new Request(`http://c${u.pathname}${u.search}`, init));
  }) as typeof fetch,
  webDistDir: "/Users/NGUYLOI/Vibecoding/Tools/zalo-mcp/gateway-web/dist",
  version: "dev",
});
serve({ fetch: app.fetch, port: PORT, hostname: "127.0.0.1" }, () => console.log(`harness http://127.0.0.1:${PORT}`));
