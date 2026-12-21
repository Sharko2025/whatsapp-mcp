/**
 * Namespace "outbox": the Outbox page (tabs, day groups, status line of each message, actions and confirm dialogs).
 * English is the source of the keys; Vietnamese in outbox.vi.ts.
 */
export const en = {
  pageTitle: "Outbox",
  pageSubtitle: "Drafts, messages waiting to send and send history - updates automatically",
  refresh: "Refresh",
  emptyTab: "No messages in “{tab}”.",
  emptyAll: "The outbox is empty.",
  onlyLatest: "Showing only the latest {limit} messages.",

  // ---------- tabs ----------
  tabAll: "All",
  tabDraft: "Drafts",
  tabApproved: "Waiting to send",
  tabSending: "Sending",
  tabSent: "Sent",
  tabFailed: "Failed",
  tabCancelled: "Cancelled",

  // ---------- status line ----------
  statusRecalled: "Deleted",
  statusRecalling: "Deleting...",
  statusDraft: "Draft, awaiting approval",
  statusSendAt: "Sends at {time}",
  statusQueued: "Waiting to send",
  statusSending: "Sending...",
  statusSent: "Sent",
  statusFailed: "Failed",
  statusRejected: "Rejected",
  statusCancelled: "Cancelled",

  // ---------- message row ----------
  modeBatch: "Batch",
  modeForwarded: "Forwarded",
  modeSingle: "Single",
  group: "Group",
  createdAt: "created {time}",
  sendsFrom: "sends from {time}",
  batchId: "batch {id}",
  shareId: "share {id}",
  openThread: "Open conversation",
  openThreadNamed: "Open conversation {name}",
  notSent: "✕ Could not send: {error}",
  notRecalled: "▲ Not deleted yet: {error}",
  note: "Note: {note}",
  recall: "Delete for everyone",
  cancel: "Cancel",
  approve: "Approve",
  sendNow: "Send now",
  showMore: "Show more",
  showLess: "Show less",

  // ---------- confirm dialogs ----------
  withFiles_one: " (with {count} file)",
  withFiles_other: " (with {count} files)",
  approveTitle: "Approve this message?",
  approveMessage: "The message to “{name}” will join the send queue and go out at the configured pace.",
  sendNowTitle: "Send this message now?",
  sendNowMessage: "The message to “{name}”{files}, scheduled for {at}, will be sent right now.",
  recallTitle: "Delete this message for everyone?",
  recallMessage:
    "The message sent to “{name}” will be deleted for everyone on WhatsApp: everyone in the chat sees “This message was deleted”. WhatsApp only allows this for about 2 days after sending. This cannot be undone.",
  recallConfirm: "Delete for everyone",
  cancelTitle: "Cancel this message?",
  cancelMessage: "The message to “{name}” will not be sent. This cannot be undone.",
  cancelConfirm: "Cancel message",
} as const;
