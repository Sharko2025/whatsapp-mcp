/**
 * Namespace "dashboardApi": texts the dashboard API (src/dashboard) returns to the browser: JSON `error` strings of the
 * routes, request validation, the dashboard password, MCP tokens. English is the source of the keys; Vietnamese:
 * dashboard-api.vi.ts. Glossary: src/gateway/i18n/server.en.ts.
 */
export const en = {
  // ---------- generic ----------
  routeNotFound: "No such route",
  noAccountYet: "No WhatsApp account yet. Go to Settings › WhatsApp accounts to link a device",
  invalidPath: "Invalid path",
  webNotBuilt: "The web interface is not built yet. Run: pnpm build:web",
  hostNotAllowed: "Host not allowed",
  needJson: "Content-Type must be application/json",
  notSignedIn: "Not signed in to the dashboard",
  gatewayRequired: "Requests must go through the WhatsApp MCP sign-in gateway",
  invalidBody: "Invalid body",

  // ---------- dashboard password ----------
  passwordAlreadySet: "A password is already set. Sign in instead",
  passwordTooShort: "The password needs at least {min} characters",
  passwordTooLong: "The password can be at most {max} characters",
  noPasswordInGatewayMode: "Passwords are not used in gateway mode",
  passwordOrConfirmMissing: "Enter the password and type it again",
  passwordMismatch: "The two passwords don't match",
  passwordNotCreated: "No dashboard password has been created yet",
  tooManyAttempts: "Too many wrong passwords. Try again in {seconds} seconds",
  wrongPassword: "Wrong password",

  // ---------- WhatsApp accounts ----------
  readOnlyMustBeBoolean: "readOnly must be true or false",
  phoneFormat: "The phone number must include the country code, e.g. 84901234567",

  // ---------- archive ----------
  threadNotFound: "No such conversation",
  messageNotInThread: "This message is not in the conversation",
  pinnedMustBeBoolean: "pinned must be true/false",
  attachmentNotFound: "No such file",
  attachmentNotFailed: "This file is not in a failed-download state",
  fileNotReady: "The file is not available yet",
  filterValues: "filter must be mentions or reactions",
  dateFormat: "Dates must be in YYYY-MM-DD format",
  filesValues: "files must be only or exclude",
  enabledMustBeBoolean: "enabled must be true/false",

  // ---------- delete from the archive / storage ----------
  noMessagesSelected: "No messages selected",
  deleteLimit: "You can delete at most {max} messages at a time",
  idsMustBeMessageNumbers: "ids must be archive message numbers",
  attachmentIdsInvalid: "attachmentIds must be attachment numbers",
  threadIdsInvalid: "threadIds must be conversation IDs",
  nothingSelectedToDelete: "Nothing selected to delete",
  removeFilesLimit: "At most {max} files at a time",
  removeThreadsLimit: "At most {max} conversations at a time",
  backupNameInvalid: "Invalid backup name",
  backupNotFound: "No backup named {name}",

  // ---------- sending, outbox, reactions, forward ----------
  threadIdOrTextMissing: "threadId or text is missing",
  whenValues: "when must be now, schedule or draft",
  replyToMustBeNumber: "replyToMessageId must be an archive message number",
  uploadsMustBeList: "uploads must be a list",
  mentionsShape: "mentions must be a list of objects with userId and text",
  outboxItemNotFound: "No such item",
  approveOnlyDrafts: "Only drafts can be approved",
  recallAlreadyPending: "This message is already waiting to be recalled",
  sendNowOnlyScheduled: "Only single scheduled messages that are not due yet can be sent now",
  cancelOnlyUnsent: "Only drafts or unsent messages can be cancelled",
  killedMustBeBoolean: "killed must be true/false",
  uploadFailed: "Uploading the file failed. Try again.",
  messageIdsMustBeList: "messageIds must be a list of archive message numbers",
  threadIdsMustBeList: "threadIds must be a list of conversation IDs",
  noteMustBeText: "note must be text",
  invalidMessageNumber: "Invalid message number",
  invalidReaction: "Invalid reaction",

  // ---------- Settings › AI connections (MCP) ----------
  tokenNeedsNameAndLifetime: "A name and a lifetime are required",
  tokenClientMustBeDomain: "client must be a domain name",
  tokenNotFound: "No such token",
  tokenClientInvalid: "Invalid app domain",
  tokenNameLength: "The token name must be 1-60 characters",
  tokenLifetimeInvalid: "The lifetime must be 30 / 90 / 180 / 365 days or never expire",
  tokenLimit: "At most {max} active tokens. Revoke some old tokens",
} as const;
