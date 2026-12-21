/**
 * Namespace "outbox": sending texts the dashboard shows. Two kinds:
 *   - computed per request (send / forward / reaction / recall refusals, upload errors, send settings): rendered in the
 *     request's language;
 *   - STORED in the account database by the daemon (outbox `error` / recall error, reaction error, Emergency stop reason):
 *     written in BACKEND_TEXT_LANG, turned into the reader's language at read time by stored-text.ts. Keep those
 *     templates specific (literal text around each {var}) so a stored row maps back to exactly one key.
 * Vietnamese: outbox.vi.ts.
 */
export const en = {
  // ---------- send refusals (dashboard: request language; MCP: always English) ----------
  readOnly: "This WhatsApp account is Read-only: nothing can be drafted or sent from it.",
  unsafeChars: "The text or note contains control characters (CR, ESC, text-direction marks...), which are not allowed.",
  emptyText: "The message is empty.",
  textTooLong: "The message is {length} characters long; the maximum is {max}.",
  threadNotInArchive: "thread_id={threadId} is not in the archive. You can only send to existing conversations; find them with list_threads.",
  scheduleIncomplete: "A scheduled message needs both a date (YYYY-MM-DD) and a time (HH:mm).",
  scheduleInvalid: "Invalid scheduled date/time: {date} {time}.",
  schedulePast: "The scheduled time {date} {time} has already passed.",
  scheduleTooFar: "You can schedule at most {days} days ahead.",
  duplicatePending: "An identical message to this person is already waiting to be sent (#{id}).",

  // ---------- batch sends (MCP send_batch) ----------
  batchEmpty: "The recipient list is empty.",
  batchTooMany: "At most {max} people per batch.",
  batchDuplicateRecipient: "Each recipient can appear only once in a batch.",
  batchSameText: "Each person needs their OWN text (the same text can't go to several people).",
  batchIsGroup: "is a group; batches don't send to groups (use a single message for a group).",
  batchItemRejected: "thread_id={threadId}: {problem} No messages were created.",
  batchOutsideWindow: "the scheduled time {time} is outside the batch window {start}:00-{end}:00, so the batch waits for the window to open",

  // ---------- daemon readiness (MCP send tools) ----------
  daemonNotReady:
    'The daemon is not ready to send (state: {state}). The user needs to link WhatsApp on the WhatsApp MCP dashboard (on a personal computer, run "pnpm start" first).',
  daemonNeverRan: "never started",
  listenerStale: "The WhatsApp listener is not active (last heartbeat: {heartbeat}). The daemon may be stopped or disconnected.",
  heartbeatNone: "none",

  // ---------- files sent by path or attachment number (MCP send_file) ----------
  filesNone: "No files to send.",
  filesTooMany: "At most {max} files per send.",
  fileRejected: "Not sent: {reason}. No messages were queued.",
  fileBlocked: '"{name}" is blocked: {reason}',
  fileInternalData: '"{name}" is blocked: internal archive data (database, login keys, logs)',
  fileNotAbsolute: '"{path}" is not an absolute path',
  fileNoExtension: '"{name}" has no file extension (needed to know the file type)',
  fileNotFound: 'file not found: "{path}"',
  fileNotAFile: '"{path}" is not a file',
  fileEmpty: '"{name}" is empty (0 bytes)',
  fileTooLarge: '"{name}" is too large ({sizeMb} MB, max {maxMb} MB)',
  attachmentMissing: "attachment #{id} is not in the archive",
  attachmentRemoved: "the file of attachment #{id} was deleted from the archive (data cleanup)",
  attachmentNotDownloaded: "attachment #{id} is not downloaded to the archive yet (status {status})",
  secretKeyDir: "it is in a folder that holds keys / passwords",
  secretEnvFile: "environment files (.env) usually hold passwords and API keys",
  secretCredentials: "the file holds passwords / login details",
  secretSshKey: "private SSH key",
  secretKeyFile: "key / certificate / password store",

  // ---------- reply with a quote ----------
  replyNotInThread: "Message #{id} is not in conversation thread_id={threadId} (get message numbers from read_thread).",
  replyRecalled: "Message #{id} was deleted for everyone and can't be replied to.",
  replyNotQuotable: "Message #{id} is a {kind} and can't be replied to with a quote.",
  kindGroupEvent: "group notice",
  kindSystem: "system message",
  kindViewOnce: "view-once message",

  // ---------- text formatting ----------
  stylesNotList: "styles must be a list",
  stylesTooMany: "At most {max} formatting ranges per message.",
  styleInvalid: "Invalid text formatting (start / len / st).",
  styleOutOfRange: "The text formatting falls outside the message text.",
  styleUnknownCode: "Unknown formatting code: {code}",

  // ---------- mentions ----------
  mentionOnlyInGroups: "Mentions (@) only work in groups; 1-to-1 chats have no mentions.",
  mentionTooMany: "At most {max} people can be mentioned per message.",
  mentionBadUserId: 'user_id "{userId}" is invalid (it must be a WhatsApp number, e.g. 84901234567@s.whatsapp.net).',
  mentionNeedsAt: 'The mention "{text}" must start with @ (e.g. "@Mango").',
  mentionNotMember: "user_id={userId} is not a member of this group according to the archive, so it is not mentioned (to avoid tagging the wrong person).",
  mentionTextMissing: '"{text}" is not in the message text (after the previous mention). List the mentioned people in the order they appear.',

  // ---------- forward ----------
  forwardNotForwardable: "Group notices, calls, view-once messages and imported messages can't be forwarded.",
  forwardNoneSelected: "No messages selected to forward.",
  forwardTooMany: "You can forward at most {max} messages at a time.",
  forwardNoneForwardable: "None of the {count} selected messages can be forwarded. {reason}",
  forwardMessageMissing: "Message #{id} is not in the archive.",
  forwardRecalled: "The message was deleted for everyone and can't be forwarded.",
  forwardNoTargets: "No conversations selected.",
  forwardTooManyTargets: "You can forward to at most {max} conversations at a time.",
  forwardTotalTooMany: "{messages} messages x {targets} recipients = {total} messages, more than the {max} allowed at a time. Select fewer messages or recipients.",
  forwardNoteTooLong: "The note is {length} characters long; the maximum is {max}.",
  forwardNoteUnsafe: "The note contains control characters, which are not allowed.",
  forwardThreadMissing: "Conversation thread_id={threadId} is not in the archive. No messages were created.",

  // ---------- reactions ----------
  reactionMessageMissing: "This message is not in the archive.",
  reactionRecalled: "The message was deleted for everyone.",
  reactionOnNotice: "You can't react to a notice.",
  reactionImported: "Imported messages have no WhatsApp ID to react to.",
  reactionInvalid: "Invalid reaction.",
  reactionTimedOut: "The daemon didn't send the reaction in time (WhatsApp may be disconnected). It was dropped; try again later.",
  reactionUnknown: "Result unknown.",

  // ---------- recall / delete for everyone ----------
  recallOnlySent: "Only sent messages can be recalled.",
  recallAlreadyDone: "This message has already been recalled.",

  // ---------- files uploaded on the dashboard ----------
  uploadNameMissing: "The file name is missing.",
  uploadNameTooLong: "The file name is longer than {max} characters.",
  uploadNameControlChars: "The file name contains control characters.",
  uploadNoExtension: '"{name}" has no file extension; an extension is needed to know the file type.',
  uploadTooBig: '"{name}" is too large (max {maxMb} MB).',
  uploadEmpty: '"{name}" is empty (0 bytes).',
  uploadTooManyFiles: "At most {max} files per message.",
  uploadDuplicate: "The same file is attached twice in one message.",
  uploadBadId: "Invalid upload ID.",
  uploadExpired: "The uploaded file can't be found (was it left unsent for too long?). Choose the file again.",
  uploadFileMissing: 'The uploaded file "{name}" can\'t be found. Choose the file again.',
  uploadNotPhoto: '"{name}" is not a photo. Send it with the Attach file button.',

  // ---------- send settings ----------
  settingsBatchGapOrder: "The minimum batch interval must be <= the maximum",
  settingsLookupGapOrder: "The shortest lookup interval must be <= the longest",
  settingsBatchWindowOrder: "The batch window start hour must be earlier than its end hour",

  // ---------- STORED: outbox item errors written by the daemon ----------
  storedOverdue: "Overdue: waited more than {hours} hours past the planned time, so it was not sent.",
  storedInterruptedSend: "The process stopped while sending; it's unclear whether the message went out. Not resent automatically; check on the phone.",
  policyContactsOnly: "WhatsApp: only send to conversations already in the archive or people in the phone's contacts (messaging strangers can get the number banned).",
  policyBatchOff: "Batch sending is off (daily cap = 0). Turn it on in the send settings only if you really need it, with a low cap.",
  policyBatchNoGroups: "Batch sending doesn't send to groups (use a single message for groups).",
  sendNoMsgId: "WhatsApp returned no message ID; it's unclear whether the message arrived",
  sendFilesUnsupported: "The daemon doesn't support sending files yet",
  forwardSourceGone: "Message #{id} is no longer in the archive to forward",

  // ---------- STORED: recall and reaction errors ----------
  recallReadOnly: "The account is Read-only: not recalled.",
  recallRefused: "WhatsApp refused to delete it: {detail}",
  messageGoneFromArchive: "This message is no longer in the archive",
  reactionReadOnly: "The account is Read-only: no reaction sent.",
  reactionKillSwitch: "Emergency stop is on ({reason}).",
  reactionRefused: "WhatsApp did not accept it: {detail}",
  reactionDaemonTimeout: "Timed out waiting for the daemon",
  recallDaemonTimeout: "Timed out waiting for the daemon; the recall request was dropped",
  unknownReason: "unknown reason",

  // ---------- STORED: Emergency stop (khóa khẩn cấp) reasons ----------
  killSendFailed: "Send #{id} failed: {detail}",
  killOnDashboard: "locked on the dashboard",
  killByHand: "locked by hand by the user",
  killMissingRow: "The send_control row is missing",
  killNoReason: "no reason recorded",
} as const;
