/**
 * Namespace "layout" (dashboard, phần A): khung sau đăng nhập - cột icon / thanh đáy, menu bánh răng, header mobile,
 * hỏi lại khi thoát trình chiếu. Tiếng Anh là nguồn của khóa; tiếng Việt ở layout.vi.ts. Glossary: xem shared.en.ts.
 */
export const en = {
  // ---------- cột icon / thanh đáy ----------
  navConversations: "Conversations",
  navConversationsShort: "Chats",
  navOutbox: "Outbox",
  navOutboxShort: "Outbox",
  navOverview: "Overview",
  navOverviewShort: "Overview",
  presentationActive: "Presenting - click to exit",
  presentationIdle: "Presentation mode: show only a few conversations while sharing your screen",
  noNumber: "No number yet",
  accountAria: "WhatsApp account: {status}",
  killSwitchOn: "Emergency stop is ON - no messages are sent",
  settings: "Settings",
  backToMessages: "Back to messages",

  // ---------- menu bánh răng ----------
  accountInfo: "WhatsApp accounts",
  data: "Data",
  syncBackup: "Sync and backup",
  manageData: "Data management",
  appearance: "Appearance",
  themeLight: "Light",
  themeDark: "Dark",
  themeSystem: "System",
  language: "Language",
  signOut: "Sign out",

  // ---------- thoát trình chiếu ----------
  exitPresentationTitle: "Exit presentation mode?",
  exitPresentationBody: "The list will show every conversation again. If you are sharing your screen, viewers will see all of them.",
  exitPresentationConfirm: "Exit presentation",
  exitPresentationCancel: "Keep presenting",
} as const;
