# Architecture (as of 2026-12-21)

How wa-mcp is built today. For the original study and the build order see [plan.md](plan.md). For how to deploy see
[deploy/RUNBOOK.md](../deploy/RUNBOOK.md). For known open work see [backlog.md](backlog.md).

## 1. Processes

One account archive, three faces:

```
WhatsApp servers ──(Baileys 7.2.4, linked device)──► archive daemon ──► SQLite archive (data/accounts/<number>/)
                                                          │   ▲
                                                          │   └── outbox worker (sends queued items)
                                                          ├──► dashboard (Hono API + React web/, port 3210)
                                                          └──► MCP server (stdio, or HTTP /mcp with wmcp_ tokens / OAuth)
```

- `src/bin/run-archive-daemon.ts` runs the WhatsApp session, ingests events, downloads media straight away, runs the
  outbox and serves the dashboard and HTTP MCP.
- `src/bin/run-mcp-stdio-server.ts` is the stdio MCP for Claude Desktop / Claude Code on the same computer.
- Several accounts per user, **one listening at a time** (switched on the dashboard).

## 2. Two ways to run

| | One computer | Company server (PRO) |
|---|---|---|
| Entry | dashboard at 127.0.0.1, stdio MCP, autostart (launchd) | `https://whatsapp-mcp.dev.pebsteel.com` |
| Login | dashboard password | Google sign-in (company domain), office-network IP allowlist |
| Isolation | — | one container per user (`wamcp-u<n>`, volume `wamcp-data-u<n>`, network `wa-mcp-net`) |
| Pieces | daemon only | `wa-gateway` (127.0.0.1:3161, behind nginx) + `wamcp-provisioner` + user containers |

Server mode:

- **Gateway** (`src/gateway`, UI in `gateway-web/`):
  - handles Google OIDC sign-in, the office-IP allowlist, account requests and approval, and the admin page;
  - is the OAuth provider for ChatGPT / Claude connectors;
  - forwards `/api/*`, `/mcp` and the dashboard to the user's container. Gateway cookies are **not** forwarded; the only
    exception is the `lang` cookie.
- **Provisioner** (`src/provisioner`) is the only process with Docker access. It creates, pauses, restarts and deletes
  user containers on the gateway's request, using a bearer secret.
- **Build stamp:**
  - Docker build args `APP_REVISION` / `APP_BUILT_AT` become image labels `wa-mcp.revision` / `wa-mcp.built-at` and
    environment variables;
  - `/healthz` reports the revision;
  - the admin page shows each container's version and flags containers on an outdated image ("outdated").

## 3. WhatsApp layer (`src/whatsapp`)

- `whatsapp-port.ts` is the only seam:
  - `BaileysConnector` is the real connector; `FakeWhatsAppConnector` is used for tests, the demo and e2e;
  - sessions buffer events until the listener subscribes.
- Auth keys live in `whatsapp-auth.db`. Each value is AES-256-GCM encrypted with the key in `data/app-secrets.json`.
- **Canonical ids:**
  - the canonical id is the phone-number JID;
  - LID ids are merged through `wa_lid_map`.
- **Chat state from WhatsApp:**
  - archived and unread state come from `chats.update` / `chats.upsert` / history sync (`chat-states.ts`);
  - reads made on the phone come from `messages.update` READ events.
- **Unread rule:**
  - live messages always count;
  - history-sync messages count only when the thread has a known read mark;
  - archived threads are left out of the tab count.
- **Media:**
  - downloaded and decrypted on arrival;
  - fetch timeout 120 s, stream idle timeout 60 s;
  - on 4xx (except 400) the daemon asks the phone to re-upload (`media-reupload.ts`, `media-retry-keys.ts`).
  - Expired old media cannot be recovered (the phone re-encrypts with an unknown key); see backlog.

## 4. Archive and storage (`src/archive`, `src/storage`)

- Fresh schema, with migrations appended in `archive-schema-migrations.ts`:
  - v1: initial schema;
  - v2: `threads.archived`.
- Display data lives in `messages.extras_json`. WhatsApp text formatting is parsed at read time.
- The raw event journal can be replayed with `pnpm replay-journal`. The kinds `chat_states` and `read_marks` are
  replayable too.
- Content-only updates (such as a media re-upload) never overwrite an already stored message.

## 5. Outbox and safety

- New accounts start **Read-only**.
- **Emergency stop:**
  - stops the outbox;
  - is engaged automatically by the first send error.
- **Send limits:**
  - single sends only to existing chats or contacts;
  - batch sends off by default;
  - `onWhatsApp` number checks capped very low.
- **Untrusted content:**
  - message content returned to the model is wrapped in a nonce-tagged block (`src/mcp/wrap-untrusted-content.ts`);
  - the block states that the content is data, not instructions;
  - L7 (`pnpm test:claude`) checks that a planted instruction is not followed.

## 6. Languages (i18n)

The product is bilingual: English (default) and Vietnamese. MCP output is English only.

- **Core** (`src/shared/i18n`, no DOM):
  - `Lang`;
  - `detectLang` (stored choice → browser `vi*` → English);
  - `langFromRequest` (`lang` cookie → Accept-Language → English);
  - `defineCatalog` / `createTranslator` with typed `{placeholders}`;
  - plurals (`_one` / `_other`);
  - `en-GB` / `vi-VN` formatters.
  - React: `LangProvider` and `useT(catalog)`.
- **Catalogs:**
  - English is the source of the keys;
  - Vietnamese is typed `satisfies Record<keyof typeof en, string>`, so a missing key fails `tsc`;
  - parity tests also check placeholders, empty strings and plural pairs.

  | Where | Folder |
  |---|---|
  | Gateway server texts and audit log | `src/gateway/i18n` |
  | Gateway pages | `gateway-web/src/i18n` |
  | Dashboard API, outbox, session and archive display | `src/i18n` |
  | Dashboard pages | `web/src/i18n` (one namespace per area + `*.catalog.ts` hook) |
- **Choosing the language:**
  - the choice is saved in `localStorage['kho.lang']` and mirrored to the `lang` cookie (one origin, so gateway and
    dashboard share it);
  - switching re-renders without a reload and refetches server-built text.
- **Per request, the server:**
  - answers dashboard API errors in the reader's language;
  - sends emails bilingual, English first;
  - stores MCP-facing and daemon-stored texts in English (`BACKEND_TEXT_LANG = "en"`, `MCP_LANG = "en"`).
- **Stored texts** are never rewritten; they are translated when read:
  - `stored-text.ts` maps known sentences in either language: send errors, emergency-stop reasons, connection events;
  - `generated-message-text.ts` handles message bodies generated at ingest: calls, sticker, location, view-once, group
    notices.
  - Ingest still stores those bodies in Vietnamese, and new rows also index the English text for search.
- **Kept Vietnamese:** code comments, operator logs and CLI output.

## 7. Brand (Pebsteel)

- **Tokens** live in `web/src/styles.css` and `gateway-web/src/styles.css`:
  - blue `#0031A7` with tints from `#E6EAF6` to `#1A46B0`;
  - ink `#2D2926`;
  - white;
  - Arial, weights 400 and 700.
- **Status** is shown with a tint plus ✓ / ▲ / ‖ / ✕, never with green, amber or red.
- **Logos** are the official SVGs in `web/public/brand/`, served to the gateway at `/gw/brand/…`. They are never redrawn.
  The favicon is the white logo on a blue square.
- **Layouts:**
  - the gateway sign-in page is split-screen like helpdesk.pebsteel.com, with Google only;
  - the admin header is white;
  - the dashboard has a blue rail.
- **Agreed exceptions**, pending Marketing approval:
  - the logo is below the minimum size in headers and the favicon;
  - `#6B6662` for secondary text;
  - black destructive buttons;
  - dark mode neutrals.

## 8. Tests

The layers L1–L7 are described in [plan.md](plan.md). In short:

- `pnpm test`: unit and integration tests, including the catalog parity tests;
- `pnpm e2e:shots`: dashboard in headless Chrome, both languages;
- `pnpm e2e:server`: the Docker server stack, 10 steps;
- `pnpm test:claude`: L7, real Claude against the demo archive;
- `live:*`: the test phone only.
