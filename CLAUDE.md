# wa-mcp (WhatsApp MCP)

An archive of every message and file of a personal WhatsApp account, with a web dashboard and MCP tools so Claude can read, search and send. It is the WhatsApp version of zalo-mcp, not a chatbot that replies to people on its own.

Status: planning is finished; no code yet. Read `docs/plan.md` (the full approved plan) and `docs/research-whatsapp-options.md` (routes, existing projects, risks, sources) before starting.
Comparison page: https://claude.ai/artifact/AZ8K5XMs8ksrUsGfdMcqVK

## Reference repo
`/Users/NGUYLOI/Vibecoding/Tools/zalo-mcp`. Copy its generic layers from there; **never modify it** from this project.
- Copy: `src/storage`, `src/outbox`, `src/mcp` (incl. `http/`, `wrap-untrusted-content.ts`, `format-messages-for-model.ts`), `src/dashboard` + `web/`, `src/gateway` + `gateway-web/` + `src/provisioner`, `src/config/app-secrets-store.ts`, `src/accounts`, `archive/raw-event-journal.ts`, `bin/replay-raw-journal.ts`, Dockerfile and compose files.
- Leave out (Zalo-only): `src/zalo/*`, Zalo PC media import, renewlink, Zalo labels, the phone-sync port, `phone-lookup` (rebuild only behind a very low cap).
- Test patterns to reuse: `FakeListener` in `src/zalo/archive-listener.test.ts`; the OAuth e2e harness (headless Chrome via CDP) in `.oauth-e2e/harness.mts` and `shots.mts`; `src/gateway/gateway-app.test.ts`.

## Decisions (user, 2026-12-18/19)
- Protocol: the official **Baileys** npm package (WhiskeySockets), pinned to an exact version, never a fork. The WhatsApp layer (`src/whatsapp/*`) is **new code** in zalo-mcp's structure. loglux/whatsapp-mcp-stream (MIT) is read only as a reference; any copied function keeps its MIT notice.
- Account: a personal or spare number, linked as a device. Use a spare number first.
- Scope: **full parity with zalo-mcp in one milestone**: archive, dashboard, outbox, send/file/reply/mention/react/delete-for-everyone/forward/schedule/draft, read sync, MCP stdio + HTTP with tokens.
- Runs both ways:
  - on one computer (127.0.0.1 dashboard, stdio MCP, autostart; add launchd for macOS);
  - on a server for many users (one container per user behind the Google-login gateway + provisioner).
- Multi-account: several accounts per user, **one listening at a time**, switched on the dashboard (same as zalo-mcp).
- Testing: automate as much as possible (layers L1–L7 in `docs/plan.md`). The user only gets the two spare numbers, links each once (QR or pairing code), keeps the phone online, and does a 5-minute phone check per release.
- Repo: the user creates it; don't `git init` or add a remote unless asked.

## Rules carried over from zalo-mcp
- **Read sync respects the account's own privacy setting.** On real Zalo (2026-12-17), with the app's read-receipt display off, the sender saw nothing and the phone's unread count still cleared, so read sync is ON by default with no extra hiding logic. Verify the same for WhatsApp (read receipts off) with the live loopback test before relying on it.
- New accounts start **read-only**; the kill switch stops the outbox; the first send error engages it.
- Message content returned to Claude is wrapped as untrusted data (prompt-injection defence).
- WhatsApp is stricter on bans than Zalo: single sends only to existing chats or contacts, batch sends off by default, `onWhatsApp` number checks capped very low.
- Download and decrypt media immediately (WhatsApp media expires; there is no renewlink).
- Never commit `data/`, auth state or `.env`.
- zalo-mcp's user-facing text and docs are in Vietnamese; follow the same unless the user says otherwise.
