# wa-mcp (WhatsApp MCP)

An archive of every message and file of a personal WhatsApp account, with a web dashboard and MCP tools so Claude can read, search and send. It is the WhatsApp version of zalo-mcp, not a chatbot that replies to people on its own.

Status (2026-12-19): v0.1.0 released (PR #1 merged). L6 daily canary (`pnpm live:canary`, self-chat only) and L7 Claude tester (`pnpm test:claude`, demo archive) added on branch `p7-canary-tester`. PRs #2 and #3 merged (PR #3 landed on `p7-canary-tester`, so branch `p9-deploy` carries it to main). Zalo leftovers removed, server names separated from zalo-mcp on the shared host (wamcp-*, port 3161, 172.31.251.0/24), `pnpm e2e:server` 9/9. Server domain: `whatsapp-mcp.dev.pebsteel.com` on n8n-staging (deployed 2026-12-20 from main 01a957d: wa-gateway + wamcp-provisioner healthy, Let's Encrypt cert to 2027-03-20, own Google client in Cloud project `ai-mcp`; `deploy/RUNBOOK.md`). P0: everything runs on the fake WhatsApp (`WHATSAPP_FAKE=true`), tests L1-L4 automated, CI in `.github/workflows/ci.yml`. P1 started 2026-12-19: spare number A linked (`live-test-data/a`), first run done, history sync complete but tiny (1 message; ~1,100 contacts, ~900 LID mappings), first anonymised fixture recorded. P4 manual loopback (`pnpm live:loopback:manual`) passed 13/13 on 2026-12-19 after fixing four real-data bugs (enum names, new-style edits, secretEncryptedMessage, Zalo-only cliMsgId in recall). Plan: `docs/plan.md`; known open work: `docs/backlog.md`; research: `docs/research-whatsapp-options.md`.

## Layout notes (WhatsApp-specific, not obvious from zalo-mcp)
- `src/whatsapp/whatsapp-port.ts` is the only seam to WhatsApp: `BaileysConnector` (real) and `FakeWhatsAppConnector` (tests, demo). Sessions buffer events until the listener subscribes; `link()` returns identity only, so the first connection after linking (the one that receives history sync) is opened from the account folder.
- Auth keys: `data/accounts/<number>/whatsapp-auth.db`, each value AES-256-GCM encrypted with the key in `data/app-secrets.json`.
- Canonical thread/contact id is the PN JID; LID ids are merged via `wa_lid_map` (`src/storage/whatsapp-directory-store.ts`).
- Message display data lives in `messages.extras_json` (`src/archive/message-extras.ts`); WA text formatting is parsed at read time.
- Fresh schema (single migration v1), not zalo-mcp's migration chain.
Comparison page: https://claude.ai/artifact/AZ8K5XMs8ksrUsGfdMcqVK

## Reference repo
`/Users/NGUYLOI/Vibecoding/Tools/zalo-mcp`. Copy its generic layers from there; **never modify it** from this project.
- Copy: `src/storage`, `src/outbox`, `src/mcp` (incl. `http/`, `wrap-untrusted-content.ts`, `format-messages-for-model.ts`), `src/dashboard` + `web/`, `src/gateway` + `gateway-web/` + `src/provisioner`, `src/config/app-secrets-store.ts`, `src/accounts`, `archive/raw-event-journal.ts`, `bin/replay-raw-journal.ts`, Dockerfile and compose files.
- Leave out (Zalo-only): `src/zalo/*`, Zalo PC media import, renewlink, Zalo labels, the phone-sync port, `phone-lookup` (rebuild only behind a very low cap).
- Test patterns to reuse: `FakeListener` in `src/zalo/archive-listener.test.ts`; the OAuth e2e harness (headless Chrome via CDP) in `.oauth-e2e/harness.mts` and `shots.mts`; `src/gateway/gateway-app.test.ts`.

## Decisions (user, 2026-12-18/19)
- Protocol: the official **Baileys** npm package (WhiskeySockets), pinned to an exact version (7.2.4 since 2026-12-20), never a fork. The WhatsApp layer (`src/whatsapp/*`) is **new code** in zalo-mcp's structure. loglux/whatsapp-mcp-stream (MIT) is read only as a reference; any copied function keeps its MIT notice.
- Account: a personal or spare number, linked as a device. Use a spare number first.
- Scope: **full parity with zalo-mcp in one milestone**: archive, dashboard, outbox, send/file/reply/mention/react/delete-for-everyone/forward/schedule/draft, read sync, MCP stdio + HTTP with tokens.
- Runs both ways:
  - on one computer (127.0.0.1 dashboard, stdio MCP, autostart; add launchd for macOS);
  - on a server for many users (one container per user behind the Google-login gateway + provisioner).
- Multi-account: several accounts per user, **one listening at a time**, switched on the dashboard (same as zalo-mcp).
- Phones (2026-12-19): one test phone (spare number A) and the user's personal phone. The personal number is **never linked** to this computer; L5 uses `pnpm live:loopback:manual`, where the user sends from the personal phone by hand.
- Testing: automate as much as possible (layers L1–L7 in `docs/plan.md`). The user only gets the two spare numbers, links each once (QR or pairing code), keeps the phone online, and does a 5-minute phone check per release.
- Repo: public https://github.com/Sharko2025/whatsapp-mcp (user approved 2026-12-19). One branch + PR per checkpoint; never merge, never push to main.

## Rules carried over from zalo-mcp
- **Read sync respects the account's own privacy setting.** On real Zalo (2026-12-17), with the app's read-receipt display off, the sender saw nothing and the phone's unread count still cleared, so read sync is ON by default with no extra hiding logic. Verified on real WhatsApp (2026-12-19, manual loopback): with A's read receipts on, the sender saw blue ticks; with them off, the sender saw none. So the same default (read sync ON, no extra hiding) holds for WhatsApp.
- New accounts start **read-only**; the kill switch stops the outbox; the first send error engages it.
- Message content returned to Claude is wrapped as untrusted data (prompt-injection defence).
- WhatsApp is stricter on bans than Zalo: single sends only to existing chats or contacts, batch sends off by default, `onWhatsApp` number checks capped very low.
- Download and decrypt media immediately (WhatsApp media expires; there is no renewlink).
- Never commit `data/`, auth state or `.env`.
- zalo-mcp's user-facing text and docs are in Vietnamese; follow the same unless the user says otherwise.
