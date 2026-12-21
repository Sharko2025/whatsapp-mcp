/**
 * Namespace "overview": the Overview page (stat cards, messages-by-day chart, storage / outbox / top conversations panels,
 * disconnections and connection events). English is the source of the keys; Vietnamese in overview.vi.ts.
 */
export const en = {
  pageTitle: "Overview",
  pageSubtitle: "Archive statistics and connection health",
  notListening: "{title} - WhatsApp session: {state}. {action}",
  notListeningTitle: "▲ The archive is not receiving new messages",
  listenerNotConnected: "listener not connected",
  openWhatsAppAccounts: "Open WhatsApp accounts",

  totalMessages: "Total messages",
  since: "Since {date}",
  archiveEmpty: "The archive is empty",
  messagesToday: "Messages today",
  sentByMe: "Sent by me: {count}",
  conversations: "Conversations",
  groups_one: "{count} group",
  groups_other: "{count} groups",
  contacts_one: "{count} contact",
  contacts_other: "{count} contacts",
  messagesByDay: "Messages by day",
  newestMessage: "Latest message: {date}",
  timeRange: "Time range",
  days_one: "{count} day",
  days_other: "{count} days",

  // ---------- chart ----------
  noData: "No data yet.",
  received: "Received",
  sent: "Sent",
  barTitle: "{day}: received {incoming}, sent {outgoing}",

  // ---------- panels ----------
  topThreads: "Most active conversations",
  topThreadsSub: "Most messages in {days} days",
  noMessagesInRange: "No messages in this period.",
  none: "None yet.",
  storageTitle: "Archive storage",
  storageSub: "Messages by source and attachments",
  bySource: "Messages by source",
  attachments: "Attachments (incl. stickers) · {size}",
  outboxTitle: "Outbox",
  outboxSub: "Messages by status",
  openOutbox: "Open outbox",

  // ---------- media stat card ----------
  openDataManagement: "Open Data management",
  downloadedFiles: "Files downloaded",
  archiveOnDisk: "The archive uses {size} on disk",
  measuringArchive: "Measuring archive size...",
  failedFiles: "▲ {count} files could not be downloaded (expired on the WhatsApp server)",

  // ---------- disconnections / connection events ----------
  showLess: "Show less",
  showAll: "Show all ({total})",
  gapOngoing: "{from} - still disconnected",
  hiddenQuick: "{count} quick reconnects under {minutes} min hidden (daemon restart, network blip)",
  gapsTitle: "Disconnections",
  gapsSub: "Last 7 days - when the listener could not receive messages",
  suspectedGaps_one: "{count} gap with possible missed messages",
  suspectedGaps_other: "{count} gaps with possible missed messages",
  noGaps: "No disconnections.",
  onlyQuick: "Only quick reconnects under {minutes} min.",
  eventsTitle: "Connection events",
  eventsSub: "Latest disconnects and reconnects of the WhatsApp session",
  noEvents: "No events yet.",
  code: "code {code}",

  // ---------- gap labels (connection-panel-display.ts) ----------
  reasonSuspected: "Possible missed messages",
  reasonNotReconnected: "Not reconnected",
  reasonAsleep: "Computer asleep",
  reasonDaemonStopped: "Daemon stopped",
  reasonNetwork: "Network lost · code {code}",
  reasonDisconnected: "Disconnected",
  backfillFilled: "Fully backfilled · {count} msgs",
  backfillFilledTitle: "The phone resent every missed message ({items} messages). The archive has {count} messages in this period.",
  backfillIncomplete: "May be missing messages",
  backfillIncompleteTitle:
    "{detail}. The archive has {count} messages in this period. Recover them with a sync from the phone (Settings › Sync and backup).",
  backfillStopped: "Backfill stopped partway",
  backfillUnknown: "Backfill unknown · {count} msgs",
  backfillUnknownTitle:
    "No backfill result was recorded for this period. The archive has {count} messages in this period. To be sure: sync that day from the phone (Settings › Sync and backup).",
  backfillSynced: "Synced from phone · {count} msgs",
  backfillSyncedTitle: "A sync from the phone covered this whole period. The archive has {count} messages in this period.",
  detailDaemonStopped: "Daemon stopped (shutdown / restart)",
  detailAsleep: "Computer asleep / process frozen",
} as const;
