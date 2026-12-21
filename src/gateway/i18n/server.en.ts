/**
 * Gateway server texts (English, the source of the keys): JSON `error` strings, OAuth error descriptions, the inline 403
 * pages and notification emails. Vietnamese: server.vi.ts.
 *
 * Glossary (keep these terms the same everywhere):
 *   archive (kho) · MCP token (token MCP) · Read-only (Chỉ đọc) · Sending on (Mở gửi) · link a device (liên kết)
 *   container · Pause (Tạm dừng) · Restart (Khởi động lại) · Pending requests (Yêu cầu chờ duyệt)
 *   office network (mạng văn phòng) · Settings › AI connections (MCP) (Cài đặt › Kết nối AI (MCP))
 */
export const en = {
  // ---------- generic ----------
  unknownError: "error",
  notFound: "Not found",
  routeNotFound: "No such route",
  needJson: "Content-Type must be application/json",
  notSignedIn: "Not signed in",
  adminOnly: "Admins only",
  gatewayNotBuilt: "The gateway pages are not built yet: run pnpm build:gateway-web",

  // ---------- /mcp, /mcp-oauth, forwarding to a user's container ----------
  mcpTokenInvalid: "Invalid MCP token. Create one in Settings › AI connections (MCP).",
  instancePausedContactIt: "Your WhatsApp MCP is paused. Contact IT.",
  instancePaused: "Your WhatsApp MCP is paused",
  noAccount: "You don't have a WhatsApp MCP account yet",
  instanceUnreachable: "Your WhatsApp MCP is starting or not running. Try again in a few minutes.",
  oauthOffContactIt: "OAuth connections are turned off. Contact IT.",
  oauthOff: "OAuth connections are turned off",
  oauthSignInAgain: "Sign-in required: connect again from your AI app",

  // ---------- office network ----------
  officeOnlyJson: "Only available on the Pebsteel office network",
  blockedTitle: "Office network only",
  blockedBody: "WhatsApp MCP can only be opened from Pebsteel office IP addresses. AI connections via MCP are not restricted.",
  oauthBlockedTitle: "Connecting is only available on the office network",
  oauthBlockedBody: "Linking ChatGPT to your WhatsApp archive has to be done once from a Pebsteel office. After that, ChatGPT works from anywhere.",
  oauthBlockedIp: "Your IP: {ip} · Need help? Contact IT.",

  // ---------- account request ----------
  alreadyHasAccount: "You already have a WhatsApp MCP account",
  requestAlreadyPending: "Request already sent and waiting for IT approval",

  // ---------- admin ----------
  needEnabled: "enabled must be true or false",
  companyEmailOnly: "Accounts can only be created for company email addresses",
  emailHasAccount: "This email already has an account",
  containerCreateFailed: "Could not create the container: {error}",
  requestNotFound: "No such request",
  userNotFound: "No such user",
  actionFailed: "{action} failed: {error}",
  confirmEmailMismatch: "Type the email exactly to confirm",
  adminCompanyEmailOnly: "Only company email addresses can be admins",
  bootstrapAdminLocked: "Initial admins (BOOTSTRAP_ADMINS) cannot be removed on this page",
  cannotRemoveSelf: "You cannot remove your own admin rights",
  lastAdmin: "There must be at least one admin",
  notAnAdmin: "This person is not an admin",
  ipInvalid: "Invalid IP address or range (e.g. 115.78.237.244 or 115.78.237.0/24)",
  ipNotFound: "No such IP",
  lastOfficeIp: "You cannot remove the last office IP: nobody could open the site",
  ownIpRange: "You cannot remove the range containing your current IP: you would lock yourself out",
  fromInvalid: "The sender address is not valid",
  recipientInvalid: "One of the recipient addresses is not valid",
  emailNotConfigured: "Notification email is not set up",
  testEmailFailed: "Test email failed: {error}",

  // ---------- emails (sent bilingual: English first) ----------
  mailRequestSubject: "WhatsApp MCP account request: {email}",
  mailRequestBody: "{email} has requested a WhatsApp MCP account.\n\nReview it at {url}",
  mailTestSubject: "WhatsApp MCP: test email",
  mailTestBody: "WhatsApp MCP notification emails are working.",

  // ---------- OAuth (descriptions go back to the AI app) ----------
  oauthNeedRedirectUris: "1 to 5 redirect_uris are required",
  oauthRedirectNotAllowed: "The return address is not allowed",
  oauthOnlyAuthorizationCode: "Only authorization_code is supported",
  oauthOnlyResponseTypeCode: "Only response_type code is supported",
  oauthOnlyResponseTypeCodeParam: "Only response_type=code is supported",
  oauthPkceRequired: "PKCE S256 is required",
  oauthOnlyMcpOauth: "Access can only be granted to /mcp-oauth",
  oauthInvalidClient: "Invalid client",
  oauthBadClientSecret: "Wrong client_secret",
  oauthBadCode: "The authorization code is wrong, already used or expired",
  oauthRedirectMismatch: "redirect_uri does not match",
  oauthPkceMismatch: "code_verifier does not match (PKCE)",
  oauthAccountInactive: "The WhatsApp MCP account is no longer active",
  oauthTokenFailed: "Could not create a token (WhatsApp MCP is starting, or already has 20 active tokens)",
  oauthUserDenied: "The user declined",
  consentExpired: "This link has expired or is not yours",
  consentNoAccount: "You don't have an active WhatsApp MCP account",
  consentBadLifetime: "Invalid expiry",
} as const;
