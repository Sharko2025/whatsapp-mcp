/**
 * Namespace "archiveDisplay": archive texts rebuilt at read time for display: group notices ("Lan added Minh"), the
 * names "You" / "Someone", and the short labels of quoted messages without text ("[Photo]"). Vietnamese:
 * archive-display.vi.ts.
 *
 * Group notice templates: {actor} and {targets} are names (shown in bold), {name} is the quoted group name (bold),
 * {value} is plain text.
 */
export const en = {
  you: "You",
  someone: "Someone",
  listAnd: " and ",
  listComma: ", ",
  listMore_one: " and {count} other",
  listMore_other: " and {count} others",

  noticeCreated: "{actor} created the group",
  noticeCreatedNamed: "{actor} created the group {name}",
  noticeJoined: "{actor} joined",
  noticeAdded: "{actor} added {targets}",
  noticeRemoved: "{actor} removed {targets}",
  noticeLeft: "{targets} left",
  noticeJoinedByLink: "{targets} joined using an invite link",
  noticePromotedOne: "{targets} is now an admin",
  noticePromotedMany: "{targets} are now admins",
  noticeDemotedOne: "{targets} is no longer an admin",
  noticeDemotedMany: "{targets} are no longer admins",
  noticeSubject: "{actor} changed the group name to {name}",
  noticeDescription: "{actor} changed the group description",
  noticeIcon: "{actor} changed the group photo",
  noticeSettings: "{actor} changed the group settings",
  noticeSettingsValue: "{actor} changed the group settings: {value}",
  noticeGeneric: "Group notice",

  quoteImage: "[Photo]",
  quoteSticker: "[Sticker]",
  quoteGif: "[GIF]",
  quoteVideo: "[Video]",
  quoteAudio: "[Audio]",
  quoteVoice: "[Voice message]",
  quoteDocument: "[Document]",
  quoteContact: "[Contact card]",
  quoteLocation: "[Location]",
  quotePoll: "[Poll]",
  quoteMessage: "[Message]",
  /** Preview of a view-once message in the unreplied list (MCP list_threads unreplied_only) */
  previewViewOnce: "[View once]",

  // Bodies the archive generates when a message is saved (stored in Vietnamese, rebuilt at read time:
  // src/i18n/generated-message-text.ts). The Vietnamese values must stay exactly what the normalizer stores.
  callMissedVoice: "Missed voice call",
  callMissedVideo: "Missed video call",
  callUnansweredVoice: "Voice call, no answer",
  callUnansweredVideo: "Video call, no answer",
  callOutgoingVoice: "Outgoing voice call",
  callOutgoingVideo: "Outgoing video call",
  callIncomingVoice: "Incoming voice call",
  callIncomingVideo: "Incoming video call",
  bodyLocation: "Location",
  bodyLiveLocation: "Live location",
  bodyViewOnce: "[View-once message - can only be viewed on the phone]",
  bodyContactCard: "Contact card",
  bodyEvent: "Event",
} as const;
