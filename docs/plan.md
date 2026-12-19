# WhatsApp version of zalo-mcp: approaches studied and recommended plan

## Context
zalo-mcp works like this: a daemon logs in to ONE personal account (via the unofficial zca-js library) and saves every message to SQLite. It keeps a raw journal plus media. Sending only happens through an outbox queue with pacing, a read-only mode and a kill switch. The MCP server (stdio and HTTP with tokens) gives Claude read, search and send tools, and there is a dashboard. The user wants the same thing for WhatsApp. This plan compares every realistic way to get at WhatsApp data and picks one.

## Ways to reach WhatsApp

| # | Route | Read history | Live messages | Send | Groups | Ban / ToS risk | Fit with zalo-mcp |
|---|---|---|---|---|---|---|---|
| A | **Baileys** (TypeScript library, connects as a linked device over WebSocket, like zca-js) | When linked, WhatsApp pushes some history (`syncFullHistory`) | yes | yes (text, media, reply, react, mention) | yes | Unofficial, against WhatsApp's terms. Low for normal personal use; HIGH for messaging strangers, bulk sends or many number checks | **Best.** Same language and runtime, so the daemon, outbox and MCP layout carry over almost unchanged |
| B | **whatsmeow** (Go, linked device; used by lharries/whatsapp-mcp, Sealjay/mcp-whatsapp, mautrix bridge) | same as A | yes | yes | yes | same as A | Means a Go sidecar plus a bridge to our TS code: two languages and an extra process. Most stable protocol library, though |
| C | **whatsapp-web.js** (Puppeteer drives web.whatsapp.com) | whatever WA Web loads | yes | yes | yes | same, plus a headless Chrome is easy to detect | Heavy (a Chromium per account) and fragile when WA Web's UI changes |
| D | **Read the macOS WhatsApp Desktop DB** (`~/Library/Group Containers/group.net.whatsapp.WhatsApp.shared/ChatStorage.sqlite`, read-only) | everything the Mac app holds | by reading the WAL file / polling | **no** | yes | **None**: nothing goes on the wire | Very good as a read-only importer or backfill. macOS only, schema undocumented, Core Data timestamps (+978307200) |
| E | **Phone backup / chat export** (Android msgstore.db.crypt15 with the 64-digit key; iOS backup ChatStorage.sqlite; "Export chat" .txt files) | full history | no | no | yes | none | One-time history import, like the existing "sync from phone" |
| F | **Official Cloud API (Meta)** + Coexistence (same number in the WA Business app) | 1-1 chats from the last ~6 months, media ~2 weeks, synced once at onboarding; **groups not synced** | webhooks (needs a public HTTPS endpoint) | only inside the 24h window, otherwise paid templates | very limited | Allowed, but since 15 Jan 2026 Meta bans *general-purpose AI chatbots* on the Business API; a personal assistant falls in a grey zone | Poor: needs a Business number, Meta app review and a public webhook; no personal account; nearly no groups |
| G | **Matrix bridge** (mautrix-whatsapp) + a Matrix MCP | via the bridge | yes | yes | yes | same as A/B | Too many moving parts for one user |
| H | **Claude in Chrome on web.whatsapp.com** | what is on screen | no | yes, by clicking | yes | low to medium | Fine for one-off tasks; no archive, search or unreplied list |

**Conclusion:** A (Baileys) is the zalo-mcp concept carried over to WhatsApp. D and E are risk-free ways to fill in old history. F does not fit a personal account.

## Recommended approach
Build **wa-mcp** as a sibling project that reuses zalo-mcp's generic layers and swaps zca-js for Baileys:

1. **Copy the generic parts**: `src/storage` (SQLite, FTS without diacritics, migrations), `src/outbox` (queue, send-policy, kill switch, read-only mode), `src/mcp` (tool registration, `wrap-untrusted-content.ts`, `format-messages-for-model.ts`, HTTP token MCP), `src/dashboard` and `web/`, `config/app-secrets-store.ts`, account registry, and the raw journal plus replay design (`archive/raw-event-journal.ts`, `bin/replay-raw-journal.ts`).
2. **Replace `src/zalo/*` with `src/whatsapp/*`**:
   - Login: QR code or **pairing code**. Signal keys (auth state) are stored encrypted, the same way `zalo-credential-store.ts` stores Zalo cookies.
   - Listener: `messages.upsert`, `messages.update` (edits/deletes), `messages.reaction`, `messaging-history.set` (history sent at link time), `groups.update`, `contacts.upsert`.
   - Normalizer: JID versus **LID** (WhatsApp's new privacy IDs), and the message types (text, extendedText, image/video/audio/document/sticker, reaction, poll, location, contact, view-once is left out).
   - Media: download and decrypt with `mediaKey` **right away**, because media on WhatsApp's servers expires. There is no "renewlink" step as in Zalo; re-request with `updateMediaMessage` if possible.
   - Sender: `sendMessage` (text, quote/reply, mentions, media, react, delete-for-everyone instead of recall, forward).
   - Read sync: `readMessages`. Follow the existing rule: respect the account's read-receipt setting.
3. **WhatsApp-specific send policy** (stricter than Zalo):
   - Single messages only to existing chats or contacts.
   - Batch sends off by default; if enabled, low cap and long gaps.
   - `lookup_phones` (`onWhatsApp`) behind a very low daily cap, because this is a known ban trigger.
   - New accounts start read-only, same as now.
4. **Optional, zero-risk importers**: macOS `ChatStorage.sqlite` (read-only, `mode=ro`) and "Export chat" .txt files, to fill in old history before the link date.
5. **The same MCP tools**, so Claude's prompts work unchanged: `list_threads` (+`unreplied_only`), `read_thread`, `search_messages`, `get_attachment`, `list_group_members`, `sync_status`, `send_message`, `send_file`, `react_to_message`, `recall_message` (meaning delete for everyone, within WhatsApp's time limit), `schedule_message`, `draft_message`, outbox tools.

### WhatsApp-specific limits to tell the user about
- A linked device is logged out if the phone stays offline for about 14 days. At most 4 linked devices.
- History at link time is only what the phone chooses to send. Older history needs importer D or E.
- Supply-chain risk: pin **official** Baileys (WhiskeySockets) at an exact version. Do not use forks; one npm fork ("lotusbail") stole sessions.
- Use a spare number first, as done for Zalo.

## Existing WhatsApp MCP projects: which saves the most time (checked 2026-12-18)
| Goal | Best existing option | Why / gap compared with zalo-mcp |
|---|---|---|
| Use something **today**, no build | **Sealjay/mcp-whatsapp**: one Go binary on whatsmeow, active, MIT | About 45 tools, rate limit, read-only mode, chat allowlist, full-history pairing. No dashboard, no outbox to approve or cancel, no search that ignores Vietnamese accents, no token-protected HTTP MCP like ours |
| Fork a **TypeScript/Baileys** base | **loglux/whatsapp-mcp-stream**: Baileys 7.2.3, better-sqlite3, Streamable HTTP, scheduling, MIT | Closest stack to ours, but very new (5★). No full-text search, no auth, no outbox policy or kill switch |
| Borrow send-safety ideas | **kahflane/whatsapp-mcp** | Minimum 2 s between sends, 100/day cap, kill switch. Uses a Baileys fork and WASM SQLite, so it's a weak base |
| Read-only on a Mac | **uhgall/whatsapp-mcp**, **openclaw/wacrawl** | Read the WhatsApp Desktop DB; FTS5; no sending |
| Avoid | lharries (unmaintained, open "Client outdated 405" bug), jlucaso1 (stale, LID bug, no license), delltrak (needs Redis), felipeadeildo (GPL, tied to Cloudflare) | – |

**Verdict:** to reach zalo-mcp-level parity, the fastest path is **the zalo-mcp skeleton plus Baileys**, reading loglux/whatsapp-mcp-stream (MIT) as reference code for the Baileys parts: auth state, LID handling, the history-sync event, media decrypt, send payloads. Reasons:
- What takes longest to build is already finished and tested in zalo-mcp: outbox and send policy, kill switch, read-only mode, accent-insensitive full-text search, dashboard, token-protected HTTP MCP, multi-account, gateway.
- No existing repo has those. Forking one of them means rebuilding all of it.
- To use WhatsApp with Claude while the new repo is built, install Sealjay/mcp-whatsapp on a spare number. Do not run both on the same number at the same time; each needs its own linked-device slot.

### Deployment modes (user confirmed 2026-12-19): both, same as zalo-mcp
- **On one computer:** one daemon, `data/accounts/<id>/` per WhatsApp account, **one account listening at a time**, switched on the dashboard, same as zalo-mcp.
- **On a server, many users:** one container per user behind the gateway (Google login, office IPs, admin page, provisioner). Each user can link several WhatsApp accounts, one listening at a time. `/mcp` uses that user's tokens.
- **Testing both modes:**
  - Every commit (L3): the gateway's isolation between users (one user's token can never reach another user's container), modelled on `src/gateway/gateway-app.test.ts`.
  - Account switching on the fake WhatsApp (L2).
  - L5 runs against the local mode and the gateway-dev compose.

### Both ways to run it are kept
- **On your own computer**: dashboard on 127.0.0.1, stdio MCP, autostart. zalo-mcp only autostarts on Windows; add a launchd version for macOS.
- **Hosted on a server**: `DEPLOY_MODE=gateway`, Dockerfile, a gateway with Google login, the provisioner, and `/mcp` protected by tokens. Copied unchanged.
- **WhatsApp-specific limits when hosted**:
  - Each container holds that person's encrypted Baileys auth state (Signal keys).
  - A data-centre IP may raise ban risk, so keep send limits low.
  - The macOS Desktop DB importer works only locally; gateway mode turns it off, just as it turns off the Zalo PC import.

### WhatsApp layer: new code, not a fork
- `src/whatsapp/*` is written fresh, in the zalo-mcp structure (listener → raw journal → normalizer → `upsertMessage`; outbox sender), on top of the official `baileys` npm package pinned at an exact version.
- loglux/whatsapp-mcp-stream (MIT) is only read as a reference. Any small function copied from it keeps its MIT notice.
- Why not fork it:
  - Its Express app and storage would not fit our daemon, outbox or storage, so we would rewrite them anyway.
  - It is new, with 5 stars.
  - We keep control of dependencies.

## Automated testing: automate as much as possible, keep the user's part to what needs a phone
zalo-mcp already has 156 `*.test.ts` files, a `FakeListener` in `src/zalo/archive-listener.test.ts`, and an OAuth e2e harness that drives headless Chrome over CDP (`.oauth-e2e/harness.mts`, `shots.mts`). wa-mcp copies those patterns and adds live tests.

| Layer | What it checks | Runs | Needs a real WhatsApp |
|---|---|---|---|
| L1 Unit | Normalizer against **recorded raw events**: the spike records real Baileys events, they are anonymised and committed as fixtures. Also JID/LID mapping, send policy, outbox, MCP formatting, media decryption with known test vectors | every commit (`pnpm test`) | no |
| L2 Fake WhatsApp | A `WhatsAppPort` interface (connect, events, send, download, readMessages, groupMetadata). `FakeWhatsApp` is in memory and scriptable: incoming messages, history set, reaction, edit/delete, disconnect, logged-out, "client outdated 405", rate-limit errors. The whole daemon runs on it: listener → DB → outbox → sender | every commit | no |
| L3 MCP end to end | The real MCP server over stdio, plus HTTP `/mcp` with a token, driven by the `@modelcontextprotocol/sdk` Client against the fake-backed daemon. Every tool is called and its output snapshotted. Gateway and OAuth go through the existing harness pattern | every commit | no |
| L4 Dashboard UI | Headless Chrome over CDP, the same way as `shots.mts`, on `seed-demo` data. Flows: open a thread, send, react, schedule, read-only hides the composer, kill switch. Screenshots in light and dark | every PR | no |
| L5 Live loopback | Two spare numbers. **A** is wa-mcp under test. **B** is a "partner bot", a second Baileys session the harness controls. Scripted: B→A every message type, reply, mention, reaction, edit, delete; B creates a group with A; A→B through the MCP tools (`send_message`, `send_file`, `react`, `recall`, `schedule`). B checks it got exactly what was sent. About 30 messages a run between two contacts, which keeps ban risk minimal | nightly + before a release | yes, the user's two spare numbers. **Manual mode** (`pnpm live:loopback:manual`, chosen 2026-12-19): B is the user's personal phone, never linked; the script says what to send, checks A itself, and asks the user what the phone shows (about 10 minutes) |
| L6 Protocol canary | Every day: connect, plus one A→B message. Catches Baileys breaking, like the lharries 405. A new Baileys release triggers L5 on a branch. Failure sends a notification | daily | yes |
| L7 Claude as tester (optional) | A headless `claude -p` run with a checklist ("find unreplied chats, search X, reply to B"), to check that a model can actually use the tool descriptions | before a release | yes |

Where tests run: L1–L4 on GitHub Actions with no secrets. L5–L6 on the user's Mac (launchd) or on the server as a cron container, so the WhatsApp keys never go into CI secrets.

### What only the user can do (everything else is automated)
1. **Once:** get 2 spare numbers. Cheapest is one phone running WhatsApp (A) and WhatsApp Business (B), or an eSIM. Register both with the SMS code.
2. **Once per number:** link it. The harness prints a QR code or an 8-character pairing code to type on the phone. The session is then kept, encrypted, in the test data folder.
3. **Ongoing:** leave that phone on Wi-Fi and plugged in. Otherwise linked devices drop after about 14 days. If a session is logged out, the harness notices and notifies; the user re-links in about 1 minute.
4. **About 5 minutes per release:** a checklist from the harness for what only the phone app shows: unread badge cleared after read sync, bold text, photo albums and reply previews in the official app.
5. Review and merge PRs.

Not recommended: automating the phone app itself (Android emulator + Appium). WhatsApp detects emulators and needs an SMS code, so it is fragile.

Comparison page for the user: https://claude.ai/artifact/AZ8K5XMs8ksrUsGfdMcqVK

## Decisions (user, 2026-12-18)
- Account: **personal or spare number**, linked as a device through Baileys.
- Code home: **a new repo the user creates**. zalo-mcp is only the reference to copy from and is **not modified**.
- Scope: **full parity in one milestone** (archive, dashboard, outbox, send/react/recall/schedule/draft, MCP stdio + HTTP token).

## Step 0 (now): seed the new project folder
Create `/Users/NGUYLOI/Vibecoding/Tools/whatsapp-mcp/`, at exactly the path the user chose, and write:
- `CLAUDE.md`: the project context for future Claude sessions:
  - what wa-mcp is;
  - the absolute path of the reference repo (`/Users/NGUYLOI/Vibecoding/Tools/zalo-mcp`) and which of its modules to copy;
  - every decision so far;
  - the rule to respect WhatsApp's read-receipt setting, carried over from the zalo-mcp memory;
  - the comparison page link.
- `docs/plan.md`: this plan, in full.
- `docs/research-whatsapp-options.md`:
  - the 8 connection routes;
  - the comparison of existing GitHub projects, with stars, dates, licenses and problems;
  - recommendations, WhatsApp risks, sources.
- `README.md`: a short status note ("planning done, build not started") with links to the two docs.

Not done: no `git init` and no remote (the user will create the repo), no code, no copying of the third-party READMEs downloaded during research. zalo-mcp itself is not touched.

## Build order inside the one milestone
Work happens in the new repo once the user gives its path.
1. Skeleton: copy the generic layers listed above, strip Zalo-only modules (Zalo PC media import, renewlink, Zalo labels, phone sync port), and get `pnpm typecheck` passing.
2. WhatsApp layer: login (QR + pairing code), encrypted auth state, listener, raw journal, normalizer, media download. Then link a spare number and measure history sync and media expiry.
3. Archive, plus the MCP read tools and dashboard thread view, all on real data.
4. Outbox sender with the WhatsApp send policy: send, file, reply, mention, react, delete for everyone, forward, schedule, draft, read sync.
5. HTTP MCP with tokens, plus multi-account switching (reused).
6. Importers: macOS `ChatStorage.sqlite` and "Export chat" .txt.

## Verification
- `pnpm test` / `pnpm typecheck`, plus unit tests for the normalizer using recorded raw events, as `normalize-zalo-event.test.ts` does.
- Live test on a spare number: link, receive 1-1, group and media messages, check they are in the DB, then `claude mcp add` and ask Claude to list unreplied chats, search and send one message.
- Read-only mode blocks sending, and the kill switch stops the outbox.
