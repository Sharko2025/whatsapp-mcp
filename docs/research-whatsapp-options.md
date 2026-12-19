# Research: how to give Claude access to a personal WhatsApp account

Researched 2026-12-18 and 2026-12-19, from the zalo-mcp project. Star counts and dates come from GitHub on 2026-12-18. Anything marked "not verified" is a claim made in a README that was not confirmed in the code.

Comparison page: https://claude.ai/artifact/AZ8K5XMs8ksrUsGfdMcqVK

## 1. The 8 ways to reach WhatsApp

| # | Route | Read | Send | Risk | Verdict |
|---|---|---|---|---|---|
| A | **Baileys** (TypeScript, linked device over WebSocket) | yes; WhatsApp pushes some history when you link | yes, everything | Unofficial, against WhatsApp's terms. Low for normal use; high for messaging strangers, bulk sends or many `onWhatsApp` number checks | **Chosen.** Same shape as zca-js in zalo-mcp |
| B | whatsmeow (Go, linked device) | yes | yes | same as A | Most mature library, but means a Go sidecar next to TypeScript |
| C | whatsapp-web.js (Puppeteer) | what WhatsApp Web loads | yes | same as A, plus a detectable headless Chrome | Heavy and fragile |
| D | macOS WhatsApp Desktop DB, read-only: `~/Library/Group Containers/group.net.whatsapp.WhatsApp.shared/ChatStorage.sqlite` (+ ContactsV2.sqlite, Message/Media/) | everything the Mac app holds | no | none | Add-on to fill in old history. Core Data timestamps (+978307200 s). Read the WAL/SHM files too. May need Full Disk Access (sources disagree) |
| E | Phone backup or exported chats (Android msgstore.db.crypt15 with the 64-digit key, iOS backup ChatStorage.sqlite, "Export chat" .txt) | full history | no | none | One-time import |
| F | Official Cloud API + Coexistence (same number in the WhatsApp Business app) | 1-1 chats from about the last 6 months, media about 2 weeks, synced once within 24 h of onboarding; **groups not synced** | only inside the 24 h window, otherwise paid templates | Allowed, but since 15 Jan 2026 Meta bans general-purpose AI chatbots on the Business API | Poor fit for a personal account |
| G | Matrix bridge (mautrix-whatsapp) + a Matrix MCP | yes | yes | same as B | Too many moving parts |
| H | Claude in Chrome on web.whatsapp.com | what is on screen | by clicking | low | One-off tasks only, no archive |

## 2. Existing WhatsApp MCP projects (GitHub, 2026-12-18)

| Repo | Stack / protocol | Stars · last push · license | Storage, search | History, media | Features | Transport | Send safeguards | Problems |
|---|---|---|---|---|---|---|---|---|
| lharries/whatsapp-mcp | Go whatsmeow bridge + Python MCP | 7093 · 2025-07-13 · MIT | SQLite, `LIKE` search | Recent window; media send and download | basic | stdio | none | Unmaintained. Many open "Client outdated (405)" issues (2025-07 to 2026-05); 284 open issues; 10+ fix PRs unmerged |
| Sealjay/mcp-whatsapp | single Go binary, whatsmeow | 33 · 2026-12-16 · MIT | SQLite cache; full-text search not verified | `-full-history`, backfill on request; media | everything, plus polls (45 tools) | HTTP daemon; stdio only via `mcp-remote` | rate limit, read-only mode, chat allowlist | needs CGO; 3 open issues |
| verygoodplugins/whatsapp-mcp | lharries fork (Go + Python) | 393 · 2026-12-04 · MIT | SQLite | history sync, media | reactions, replies, mentions | stdio + HTTP | bridge token | 99 open issues |
| FelixIsaac/whatsapp-mcp-extended | lharries fork + web UI | 50 · 2026-12-17 · MIT | SQLite | history sync, media | reactions, polls, groups | Streamable HTTP | anti-ban claim not verified | – |
| adelaidasofia/whatsapp-mcp (PyPI) | Go whatsmeow + Python FastMCP | 9 · 2026-12-17 · MIT | SQLite, encrypted at rest (SQLCipher) | media; can import an old Baileys store | reactions, replies | stdio | `confirm_send` on every send, audit log | small project |
| jlucaso1/whatsapp-mcp-ts | TypeScript, Baileys ^6.7 | 77 · 2026-01-23 · **no license** | SQLite, `LIKE` | sync only, no media | text only (6 tools) | stdio | none | newer "LID" contact IDs break every chat lookup; Smithery install fails; stale |
| **loglux/whatsapp-mcp-stream** | TypeScript, Baileys 7.2.3, better-sqlite3, Express | 5 · 2026-12-17 · MIT | messages + media in `store.sqlite`; search method not verified | media download and send | replies, mentions, reactions, polls, edit/delete, scheduled messages | Streamable HTTP | **no auth** (they say to put a gateway in front); rate limit not verified | very new |
| kahflane/whatsapp-mcp | TypeScript, Baileys fork (@innovatorssoft), node-sqlite3-wasm, Node or Bun | 10 · 2026-05-31 · MIT | SQLite; says full-text, code uses `LIKE` | full-history flag; media | everything (87 tools) | stdio | **min 2 s between sends, 100/day cap, kill switch** (in `config.ts`) | stale for 6 months |
| delltrak/wamcp | TypeScript, Baileys 7 rc **or** Cloud API, drizzle | 33 · 2026-12-11 · MIT | SQLite or Postgres | history, media | 195 tools | stdio + HTTP | send queue, 20 msg/min | **needs Redis**; heavy |
| finereli/whatsapp-mcp | TypeScript, Baileys 7.0.0, Cloudflare Workers | 430 · 2026-12-17 · MIT | encrypted SQLite per user, encrypted search | history on link; voice notes | **read-only** | remote HTTP + OAuth | cannot send | self-hosting needs the paid Cloudflare plan |
| felipeadeildo/whatsapp-mcp | TypeScript, Cloudflare; baileyrs (Rust → WASM) | 107 · 2026-12-17 · **GPL-3.0** | SQLite FTS; keeps deleted messages | voice transcription | yes, plus webhooks | remote HTTP + OAuth | sends never repeat on retry | GPL; tied to Cloudflare |
| uhgall/whatsapp-mcp | Python, reads the macOS WhatsApp Desktop DB | 1 · 2026-12-17 · no license | read-only, FTS5, activity-log UI | whatever the desktop app has | read-only | stdio + HTTP OAuth | – | Mac only |
| openclaw/wacrawl | Go, macOS Desktop DB (not an MCP; third-party `wacrawl-mcp`) | 324 · 2026-12-17 · MIT | SQLite FTS5, web viewer | desktop app data | read-only | – | – | Mac only |
| tonydgbd / aukik / ZadeFrontier | lharries copies | 0–2 · Apr–Jun 2025 | – | – | – | – | – | abandoned |

Seen but not reviewed: BrOrlandi/whatsapp-mcp-local (Go desktop app, 177★), edouard-claude (Rust + Go), rodrigopg (lharries fork with LID fixes), rosroyros/awesome-whatsapp-mcp (a curated list).

## 3. Recommendations
- **Build wa-mcp** from the zalo-mcp skeleton (storage, outbox, MCP, dashboard, gateway) plus a **new WhatsApp layer** on the official Baileys npm package (WhiskeySockets), pinned to an exact version. Do not fork an existing repo: none has an outbox/pacing/kill switch, search that ignores accents, a Zalo-style dashboard and token-protected HTTP MCP together.
- **Read only as reference:** loglux/whatsapp-mcp-stream (MIT) for LID IDs, history sync, media decryption and send payloads; kahflane/whatsapp-mcp for pacing and caps. Any small function copied keeps its MIT notice.
- **Use today, optional:** Sealjay/mcp-whatsapp on a spare number while building. Don't run it on the same number as wa-mcp later; each takes one linked-device slot.
- **Avoid as a base:** lharries (405 unfixed), jlucaso1 (stale, LID bug, no license), delltrak (Redis), felipeadeildo (GPL, Cloudflare).

## 4. WhatsApp-specific risks
- **Ban:** messaging strangers, bulk sends and many `onWhatsApp` number checks are the known triggers (from community reports, not Meta). Keep batch sends off by default and number checks capped very low; new accounts start read-only. kahflane advises a dedicated number and only about 20 messages a day in the first week.
- **Linked device:** the phone must come online about every 14 days or the linked device is logged out. At most 4 linked devices.
- **History:** only what the phone sends when you link. For older messages, use importers D or E.
- **Media:** download and decrypt right away with the `mediaKey`; files expire on WhatsApp's servers, and there is no Zalo-style renewlink.
- **Supply chain:** a fake npm fork of Baileys ("lotusbail") stole sessions. Use only the official package, pinned exactly.
- **Server hosting:** each container holds that user's Signal keys (as sensitive as Zalo cookies). A data-centre IP may look less like a normal companion device, so keep send limits low there.
- **Meta policy:** the Business API ban on general-purpose AI chatbots (effective 15 Jan 2026) doesn't apply to a personal linked device, but it shows Meta's stance.

## Sources
- https://github.com/Sealjay/mcp-whatsapp
- https://github.com/loglux/whatsapp-mcp-stream
- https://github.com/kahflane/whatsapp-mcp
- https://github.com/lharries/whatsapp-mcp
- https://github.com/finereli/whatsapp-mcp
- https://github.com/openclaw/wacrawl
- https://pkg.go.dev/github.com/sealjay/mcp-whatsapp
- https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform/
- https://respond.io/blog/whatsapp-chatbot-policy-2026
- https://docs.360dialog.com/docs/hub/embedded-signup/whatsapp-coexistence
- https://developers.telnyx.com/docs/messaging/whatsapp/coexistence
- https://support.wati.io/en/articles/11822421
- https://whatsapp.checkleaked.cc/es/blog/avoid-whatsapp-ban
- https://whatsapp.checkleaked.cc/es/blog/whatsapp-multi-device-protocol
- https://cybersecuritynews.com/whatsapp-chat-stored-unencrypted-macos-and-ios/
- https://andreafortuna.org/2026/07/14/whatsapp-forensics-2026/
