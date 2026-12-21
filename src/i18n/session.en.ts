/**
 * Namespace "session": WhatsApp account, linking and connection texts the dashboard shows (Settings › WhatsApp accounts,
 * the Overview connection panel). The daemon holds or stores them in BACKEND_TEXT_LANG (session `lastError` in memory,
 * `connection_events.detail`, `backfill_runs.detail`); stored-text.ts turns them into the reader's language. Error
 * details from WhatsApp / Baileys or the OS are inserted as-is in {detail}. Operator log lines stay Vietnamese and are
 * not here. Vietnamese: session.vi.ts.
 */
export const en = {
  // ---------- accounts and sessions ----------
  unknownAccount: "No WhatsApp account {id}",
  loginCooldown:
    "WhatsApp was just linked or opened. Wait {seconds} more seconds and try again (opening sessions in quick succession can look like a bot to WhatsApp)",
  qrExpired: "The QR code has expired. Create a new one",
  linkIncomplete: "Linking did not complete",
  linkFailed: "Linking failed: {detail}",
  connectRetry: "Can't connect to WhatsApp yet. Retrying in {seconds} seconds: {detail}",
  archiveStartFailed: "Linked, but the archive could not start: {detail}",
  unlinkedByWhatsApp:
    "WhatsApp unlinked this device (removed on the phone, or the phone hasn't opened WhatsApp for ~14 days). Link it again.",
  unlinked401: "WhatsApp reported that the device was unlinked (401)",

  // ---------- from the WhatsApp connection (src/whatsapp) ----------
  linkCodeExpired: "The link code has expired. Create a new one",
  linkFailedCode: "Linking failed ({code}): {detail}",
  connectionRefused: "WhatsApp refused the connection ({code}): {detail}",
  notConnected: "WhatsApp is not connected",
  deviceNotLinked: "No device linked",
  loggedOut: "WhatsApp unlinked this device. Link it again",
  linkedUnknownNumber: "Linked, but the number is unknown",
  authDecryptFailed:
    "Can't decrypt the WhatsApp keys: CREDENTIALS_ENCRYPTION_KEY is not the key used when linking, or the file is damaged. Link the device again.",

  // ---------- STORED: connection events and history batches (Overview) ----------
  eventDaemonStopped: "The process stopped suddenly (recorded on restart)",
  eventSuspended: "The computer slept or the process froze (recorded on resume)",
  eventResumed: "Listening again after the computer woke up",
  backfillNewSession:
    "The device was just linked again: history only includes what the phone chose to send; import older messages from WhatsApp Desktop or an exported chat file",
  backfillDisconnected: "Connection lost during a history batch",
  backfillStopped: "Stopped during a history batch",
} as const;
