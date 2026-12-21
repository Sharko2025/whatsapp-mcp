/**
 * Namespace "gatewayAccess": sign-in, access denied, account request / pending / paused, OAuth consent and error pages.
 * English is the source of the keys; Vietnamese in access.vi.ts. Pebsteel brand texts that are already English
 * (INDUSTRIAL EXCELLENCE, Engineered for strength, the vision sentence, PROJECTS DELIVERED…) are not translated.
 *
 * Glossary: archive (kho) · MCP token (token MCP) · Read-only (Chỉ đọc) · Sending on (Mở gửi) · link a device (liên kết)
 * container · Pause (Tạm dừng) · Restart (Khởi động lại) · Pending requests (Yêu cầu chờ duyệt) · office network
 * (mạng văn phòng) · Settings › AI connections (MCP) (Cài đặt › Kết nối AI (MCP)).
 */
export const en = {
  // ---------- admins only ----------
  adminsOnlyTitle: "Admins only",
  adminsOnlyBody: "The account {email} cannot open the admin page.",
  backToApp: "Back to WhatsApp MCP",

  // ---------- sign in ----------
  oauthRequesting: "{app} ({host}) is requesting access to your WhatsApp archive",
  signInToConnect: "Sign in to connect {app}. You will then see the permission page.",
  signInLead: "Sign in with your company Google account to continue.",
  continueWithGoogle: "Continue with Google",
  oauthSteps: "Step 1 of 2: sign in · Step 2 of 2: allow",
  signInNote:
    "Only available on the Pebsteel office network. First time here? Sign in with your company email and request an account; you can start once IT approves it.",

  // ---------- access denied ----------
  deniedTitle: "Access denied",
  deniedDomain: "The account {email} cannot use WhatsApp MCP. Please use your company email, or contact IT.",
  deniedExpired: "Sign-in took too long or was interrupted. Please try again.",
  deniedCancelled: "Sign-in was cancelled or refused by Google.",
  deniedExchange: "Could not confirm the sign-in with Google. Please try again.",
  deniedInvalid: "The sign-in details were not valid.",
  useAnotherAccount: "Use another account",

  // ---------- account state ----------
  pausedTitle: "WhatsApp MCP is paused",
  pausedBody: "IT has paused WhatsApp MCP for {email}. Your data is kept; contact IT to resume it.",
  pendingTitle: "Request sent",
  pendingBody: "Your account request for {email} was sent at {time}. You can use WhatsApp MCP once IT approves it; reload this page to check.",
  reload: "Reload",
  noAccountTitle: "No WhatsApp MCP account yet",
  previousDeclined: "Your previous request was declined: {reason}. You can send a new one.",
  noReasonGiven: "no reason given",
  noAccountForApp: "{app} needs a WhatsApp archive for {email} to connect. Request an account; once IT approves it, connect again from {app}.",
  noAccountBody: "{email} does not have an account yet. Send a request; you can start once IT approves it.",
  noteLabel: "Note for IT",
  notePlaceholder: "Note for IT (optional)",
  sending: "Sending...",
  requestAccount: "Request an account",
  signOutGoogle: "Sign out of Google",

  // ---------- OAuth consent ----------
  lifetimeNever: "Never",
  lifetimeDays: "{days} days",
  lifetimeDaysDefault: "{days} days (default)",
  connectedTitle: "{app} is connected",
  declinedTitle: "You declined {app}",
  returning: "Returning to {app}… If nothing happens, use the button below.",
  connectionName: "Connection name",
  expires: "Expires",
  expiresOn: "{date} ({days} days)",
  backTo: "Back to {app}",
  revokeAnytime: "Revoke it anytime in Settings › AI connections (MCP).",
  consentTitle: "{app} wants to connect to your WhatsApp archive",
  fieldApp: "App",
  returnsTo: "returns to {host}",
  fieldAccount: "Account",
  fieldNumber: "WhatsApp number",
  sendingOn: "✓ Sending on",
  readOnly: "▲ Read-only",
  noNumber: "No number yet (link one in WhatsApp MCP)",
  willBeAbleTo: "{app} will be able to",
  canRead: "✓ Read and search messages and chats",
  canSend: "✓ Send messages for you (the number has sending on)",
  cannotSend: "✕ Cannot send messages: the number is Read-only",
  hintReadOnly: "To allow reading only, switch the number to Read-only in Settings › WhatsApp accounts.",
  hintSend: "To allow sending, turn sending on in Settings › WhatsApp accounts.",
  expiresHelp: "The connection appears in Settings › AI connections (MCP); revoke it anytime.",
  neverWarning: "▲ Never expires: remember to revoke it when you no longer need it.",
  deny: "Deny",
  allow: "Allow",
  officeOnlyFooter: "This page is only available on the Pebsteel office network",

  // ---------- OAuth error ----------
  oauthErrorTitle: "This connection request can’t be completed",
  oauthErrorClient: "This app is not allowed to connect. Only ChatGPT (chatgpt.com) and Claude (claude.ai) are allowed.",
  oauthErrorRedirect: "The app's return address is not allowed. Only ChatGPT (chatgpt.com) and Claude (claude.ai) can connect.",
  oauthErrorRedirectHost: "The app's return address is not allowed: {host}. Only ChatGPT (chatgpt.com) and Claude (claude.ai) can connect.",
  oauthErrorExpired: "The link is older than 10 minutes or is not yours. Click Connect again in ChatGPT.",
  oauthErrorDisabled: "IT has turned off OAuth connections. Contact IT, or use the /mcp address with a token (Settings › AI connections).",
} as const;
