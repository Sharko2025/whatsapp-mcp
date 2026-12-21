/**
 * Namespace "search" (dashboard, phần A): tìm chung ở cột danh sách hội thoại (Tất cả / Liên hệ / Tin nhắn / File, Tìm gần
 * đây, Lọc tin nhắn) và bảng "Tìm kiếm trong trò chuyện" (lọc người gửi / ngày gửi). Tiếng Anh là nguồn của khóa; tiếng
 * Việt ở search.vi.ts. Glossary: xem shared.en.ts.
 */
export const en = {
  // ---------- tab kết quả tìm chung ----------
  tabAll: "All",
  tabContacts: "Contacts",
  tabMessages: "Messages",
  tabFiles: "Files",

  // ---------- mục kết quả ----------
  sectionContacts: "Contacts ({n})",
  sectionMessages: "Messages ({n})",
  sectionFiles: "Files ({n})",
  seeAllContacts: "See all contacts",
  seeAllMessages: "See all messages",
  seeAllFiles: "See all files",
  seeMore: "See more",
  searching: "Searching...",
  noResults: "No results.",

  // ---------- chưa gõ gì ----------
  recentTitle: "Recent searches",
  recentEmpty: "No conversations opened from search yet.",
  recentRemove: "Remove from recent searches",
  filterTitle: "Filter messages",
  filterMentions: "Mentions",
  filterMentionsEmpty: "No messages mention you yet.",
  filterReactions: "Reactions",
  filterReactionsEmpty: "None of your messages have reactions yet.",

  // ---------- tìm trong một hội thoại ----------
  inChatTitle: "Search in chat",
  inChatClose: "Close search in chat",
  inChatPlaceholder: "Search by keyword",
  inChatLabel: "Search in chat",
  clear: "Clear",
  filterBy: "Filter by:",
  inChatHint: "Type a keyword, or pick a sender / date to find messages and files in this chat.",
  inChatNothing: "No matching messages or files.",
  inChatMessages: "Messages",
  inChatFiles: "Files",
  inChatNoMessages: "No matching messages.",
  inChatNoFiles: "No matching files.",

  // ---------- bộ lọc ----------
  sender: "Sender",
  senderSearch: "Search names",
  senderSelf: "{name} (you)",
  date: "Date",
  all: "All",
  datePickRange: "Pick a date range",
  apply: "Apply",
  presetToday: "Today",
  preset7d: "Last 7 days",
  preset30d: "Last 30 days",
} as const;
