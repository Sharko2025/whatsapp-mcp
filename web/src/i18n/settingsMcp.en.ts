/**
 * Namespace "settingsMcp": Settings › AI connections (MCP) - the two ways to connect (① sign-in with OAuth for ChatGPT on the
 * web, ② MCP token for desktop apps and command-line tools), token tables, the MCP call log and the per-app setup steps.
 * The config snippets themselves (JSON, command lines, field names) are not translated. English is the source of the keys;
 * Vietnamese in settingsMcp.vi.ts.
 */
export const en = {
  title: "AI connections (MCP)",
  intro: "Let AI apps read your WhatsApp messages (and send messages, if the number has Sending on).",
  introTwoWays: " There are two ways to connect, depending on the app you use.",
  noNumber: "No WhatsApp number yet: the AI cannot read anything. Link a number in WhatsApp accounts.",
  readOnlyBanner: "This number is {readOnly}: {who} can only read, not send. To let the AI send: WhatsApp accounts › Turn sending on.",
  readOnly: "Read-only",
  readOnlyBoth: "both {one} and {two}",
  readOnlyAllTokens: "every token",
  openWhatsAppAccounts: "Open WhatsApp accounts",
  wayLabel: "way {n}",

  // ---------- way cards ----------
  oauthWayTitle: "Sign-in (OAuth)",
  connections_one: "{count} connection",
  connections_other: "{count} connections",
  off: "Off",
  oauthForWhom: "For ChatGPT on the web (chatgpt.com)",
  oauthDesc: "No token needed. Click Connect in ChatGPT, sign in with Google, click Allow.",
  tokenWayTitle: "Token",
  tokens_one: "{count} token",
  tokens_other: "{count} tokens",
  tokenForWhom: "For desktop apps and command-line tools",
  tokenDesc: "{apps}. Create a token, then paste it into the app.",
  whichWay: "Not sure which to pick? ChatGPT in the browser: way {one}. Any other app: way {two}.",
  seePart: "See part {n} ↓",

  // ---------- token part ----------
  tokenPartTitle: "Connect with a token",
  tokenPartSub: "One token per app. A token is shown only once when created, with paste instructions for each app.",
  mcpAddress: "MCP address",
  tokensInUse: "Tokens in use ({count})",
  noTokensTitle: "No tokens yet",
  noTokensText: "Name it after the app and computer (e.g. “Claude Desktop - laptop”), choose an expiry, click Create token.",
  lostToken: "Lost a token? Revoke the old one and create a new one. Tokens that never expire should be revoked when no longer used.",

  // ---------- OAuth part ----------
  oauthPartTitle: "Connect by signing in (OAuth)",
  oauthPartSubOn: "No token to create. Link the first time on the office network; after that ChatGPT works from anywhere.",
  oauthPartSubOff: "IT has turned this way of connecting off.",
  oauthAddress: "OAuth address",
  oauthStepsTitle: "How to connect in ChatGPT",
  step: "Step {n}",
  oauthStep1: "Plugins › Add › Add custom MCP server",
  oauthStep2: "Paste the address above into Server URL, set Authentication to {oauth}, click Connect",
  oauthStep3: "Sign in to Google with your company email (on the office network)",
  oauthStep4: "Choose an expiry, click {allow}. The connection appears in the table below",
  allow: "Allow",
  oauthOffBody: "ChatGPT on the web cannot reach WhatsApp MCP for now; existing OAuth connections will work again when IT turns this back on.",
  oauthOffNeedNow: "Need it now? Use way {two} Token with ChatGPT Desktop, or contact IT.",
  goToToken: "Go to {two} Token",
  connectionsTitle: "Connections ({count})",
  noConnectionsTitle: "No apps connected yet",
  noConnectionsText: "Do the 4 steps above in ChatGPT. Once you click Allow, the connection shows up here.",
  oauthExpiryNote: "When it expires, ChatGPT opens the sign-in page again. Once revoked, ChatGPT cannot call it until you click Connect again.",

  // ---------- revoke ----------
  revokeConnectionTitle: "Revoke the connection “{name}”?",
  revokeConnectionMessage: "{name} ({client}) will no longer be able to call. To use it again: click Connect in that app and Allow.",
  revokeTokenTitle: "Revoke the token “{name}”?",
  revokeTokenMessage: "Apps using this token will no longer be able to call. This cannot be undone; to use it again, create a new token and paste it into the app.",
  revoke: "Revoke",

  // ---------- tables ----------
  copy: "Copy",
  colName: "Name",
  colApp: "App",
  colPrefix: "Prefix",
  colLinkedAt: "Linked",
  colCreatedAt: "Created",
  colExpires: "Expires",
  colLastUsed: "Last used",
  colActions: "Actions",
  neverExpires: "Never expires",
  neverUsed: "never used",

  // ---------- call log ----------
  callLogTitle: "MCP call log (latest)",
  filterByWay: "Filter by way of connecting",
  all: "All",
  refresh: "Refresh",
  noCallsThisWay: "No calls this way yet.",
  noCalls: "No calls yet.",
  colAt: "Time",
  colConnection: "Connection",
  colTool: "Tool",
  colResult: "Result",
  colIp: "IP",
  viaOauth: "Way 1: OAuth (/mcp-oauth)",
  viaToken: "Way 2: Token (/mcp)",
  callLogNote: "Only the time, connection, tool, result and IP are recorded. Message content is not.",
  outcomeOk: "✓ OK",
  outcomeToolError: "▲ Tool error / refused",
  outcomeRateLimited: "▲ Too many calls",
  outcomeUnauthorized: "✕ Wrong token",
  outcomeBlocked: "✕ IP blocked",
  outcomeError: "✕ Server error",

  // ---------- create token ----------
  newToken: "New token",
  tokenName: "Name (to recognise which app uses it)",
  tokenNamePlaceholder: "e.g. Claude Desktop - laptop",
  expiry: "Expiry",
  oneYear: "1 year",
  days_one: "{count} day",
  days_other: "{count} days",
  creating: "Creating...",
  createToken: "Create token",
  neverExpiresWarning: "▲ This token never expires: remember to revoke it when you stop using it.",

  // ---------- created token ----------
  createdTitle: "New token: “{name}”",
  shownOnce: "Shown only once. Copy it and keep it safe.",
  copyToken: "Copy token",
  pasteWhere: "Which app will you paste it into?",
  appsUsingToken: "Apps that use a token",
  useOauthInstead: "Using ChatGPT in the browser (chatgpt.com)? No token needed: use way {one} Sign-in (OAuth) above.",
  doneHide: "I've saved the token, hide it",

  // ---------- per-app setup steps (mcp-client-snippets.ts) ----------
  hintClaudeAi:
    "1. Open Settings › Plugins.\n" +
    "2. The first time, if there is no Add button: click Browse plugins (at the end of the list) to open the Plugins page. After that the Add button is there.\n" +
    "3. On the Plugins page: Add ▾ › Add custom connector.\n" +
    "4. Paste the Server URL below, click Continue.\n" +
    "5. Change Name to Pebsteel WhatsApp MCP; leave Sign-in method as API key; paste the token into API key; keep Send as Authorization: Bearer.\n" +
    "6. Click Add. Once you see Connected, you're done.",
  hintChatgpt:
    "1. Open Settings › Plugins › MCPs tab, click Add › Connect to a custom MCP.\n" +
    "2. Name as below; Type: Streamable HTTP; URL as below (ending in /mcp).\n" +
    "3. Leave Bearer token env var EMPTY. Under Headers add Key Authorization, Value Bearer + a space + the token.\n" +
    "4. Click Save, go back to the MCPs list and click ↻: once you see 16 tools, you're done.",
  hintClaudeCode: "Run once in a terminal:",
  hintGeminiCli: "Add to ~/.gemini/settings.json:",
  hintAntigravity: "Add to ~/.gemini/config/mcp_config.json:",
} as const;
