/**
 * Namespace "whatsappAccount": Settings › WhatsApp accounts and the first-run /whatsapp page (number in use, linking with a
 * QR code or a pairing code, list of numbers, Read-only / Sending on). English is the source of the keys; Vietnamese in
 * whatsappAccount.vi.ts.
 */
export const en = {
  pageTitle: "WhatsApp accounts",
  pageSubtitle: "Link a WhatsApp number so the archive starts saving messages",

  // ---------- account panel: confirm dialogs ----------
  linkOtherTitle: "Link another number?",
  linkOtherMessage:
    "The number in use stops listening while you link (its keys are kept, so switching back needs no new link). The archive moves to whichever number you link.",
  linkOtherConfirm: "Create code",
  switchTitle: "Switch to {name}?",
  switchCurrentStops: "{name} will stop listening; its data stays as it is. ",
  switchBody:
    "When you come back to a number, messages that arrived while it was not running are resent by the phone (as long as WhatsApp was opened on it within the last 14 days).",
  switchNeedsRelink: " This number must be linked again after switching.",
  switchConfirm: "Switch",
  sendingOnTitle: "Turn sending on for {name}?",
  sendingOnMessage:
    "Once on, Claude (via MCP) and the dashboard can send messages as this number - only to existing chats or people in your contacts. Turn it on only for your own number; keep borrowed or test numbers Read-only.",
  sendingOnConfirm: "Turn sending on",

  // ---------- link chooser ----------
  linkTitle: "Link WhatsApp",
  linkSubtitle: "The archive runs as a linked device (like WhatsApp Web) - your phone keeps working as usual",
  linkIntro:
    "Start with a {spare}. Open WhatsApp on the phone at least once every 14 days, or WhatsApp removes linked devices on its own. Older history only includes what the phone chooses to send while linking.",
  spareNumber: "spare number",
  linkWithQr: "Link with QR code",
  later: "Later",
  phonePlaceholder: "Phone number with country code, e.g. 84901234567",
  getPairingCode: "Get pairing code",

  // ---------- link panel (QR / pairing code) ----------
  statusWaitingScan: "On your phone: WhatsApp › Settings › Linked devices › Link a device, then scan this code.",
  statusWaitingCode: "On your phone: WhatsApp › Settings › Linked devices › Link a device › Link with phone number instead, then enter this code.",
  statusExpired: "The code has expired. Click “New code” to get another one.",
  statusDeclined: "You declined the link on your phone.",
  qrAlt: "QR code to link WhatsApp",
  codeExpired: "Code expired",
  creatingCode: "Creating code...",
  linkWithPairingCode: "Link with pairing code",
  waitingForCode: "Waiting for WhatsApp to create a code...",
  newCode: "New code",
  cancel: "Cancel",

  // ---------- number list ----------
  numbersTitle: "WhatsApp numbers",
  numbersSubtitle: "Only one number listens at a time. Switching does not delete the old number's data.",
  linkAnother: "Link another number",
  noNumbers: "No numbers yet - link a device to add the first one.",
  numberLine: "number {id}",
  folderLine: "folder {id}",
  lastUsed: " · last used {date}",
  needsRelink: " · needs linking again",
  readOnly: "Read-only",
  allowSendingHint: "Allow writing and sending messages through this number",
  readOnlyHint: "Only listen and save messages; send nothing through this number",
  turnSendingOn: "Turn sending on",
  switchToReadOnly: "Switch to Read-only",
  inUse: "In use",
  switchTo: "Switch to",

  // ---------- number in use ----------
  stopTitle: "Stop listening?",
  stopMessage: "While stopped, new messages do not reach the archive (click Run again and the phone resends what was missed). The link keys are kept.",
  stopConfirm: "Stop",
  unlinkTitle: "Unlink {name}?",
  unlinkMessage:
    "Stops listening, removes this device from WhatsApp (the phone will see one linked device fewer) and DELETES the keys on the server. To run again you must link again. Messages already saved in the archive stay as they are.",
  unlinkConfirm: "Unlink",
  inUseTitle: "Number in use",
  inUseSubtitle: "Updates every 15 seconds, every 2 seconds while linking",
  listener: "Listener",
  connected: "Connected",
  notConnected: "Not connected",
  newMessagesArriving: "New messages are reaching the archive",
  retryAt: "Reconnects automatically at {time}",
  newMessagesNotArriving: "New messages are not reaching the archive",
  lastHeartbeat: "Last heartbeat",
  waitingNote:
    "▲ {waiting}. No need to link again - this is common on a flaky network. To hurry it up, click {reconnectNow}; messages from while it was disconnected are resent by the phone once it reconnects (the phone needs to be online).",
  gaveUp: "WhatsApp closed the connection and will not allow a reconnect (another device took over, or it was blocked). ",
  openFailed: "The session could not be opened. ",
  reloginNote: "Click {relink}, then link / enter the pairing code on your phone. You can try {run} first if it was just a brief network error.",
  lastError: "Last error: {error}",
  relink: "Link again",
  link: "Link",
  running: "Starting...",
  run: "Run",
  reconnecting: "Reconnecting...",
  reconnectNow: "Reconnect now",
  stopping: "Stopping...",
  stop: "Stop",
  unlinking: "Unlinking...",
  unlink: "Unlink",
  stoppedNote: "The link keys are still here: click {run} to listen again without linking again.",
} as const;
