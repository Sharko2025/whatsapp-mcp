> Bản tiếng Việt: [huong-dan-su-dung.md](huong-dan-su-dung.md)

# wa-mcp user guide

wa-mcp saves **every message and file** of one WhatsApp account on your computer, lets you browse them on a private web
page (the dashboard), and lets **Claude** read, search, draft and send messages for you when you ask. It does **not** reply
to anyone on its own: every outgoing message is requested by you, or by Claude on your instructions.

This guide covers version 0.1.0 running on a Mac. To run it on a server for many people, see
[deploy/RUNBOOK.md](../deploy/RUNBOOK.md); if your company already runs one for you, see section 13.

The dashboard is in English by default. To switch to Vietnamese, use **English | Tiếng Việt** on the sign-in page or in the
gear menu at the bottom of the sidebar. The MCP tools always answer Claude in English.

---

## 1. Read this first: risks and safety rules

wa-mcp connects to WhatsApp through the **Baileys** library (the protocol WhatsApp Web uses, not an official WhatsApp API).
WhatsApp **may ban numbers** that use unofficial tools, especially when they send a lot or message strangers. So:

- **Try a spare number first.** Move to your main number only once you are comfortable.
- **A new number always starts as Read-only**: it saves messages but sends nothing until you turn sending on (section 5).
- **Only message people you know**: chats that already have messages in the archive, or people in your phone contacts.
  Sending to strangers is blocked.
- **Batch sending is off by default.** Checking whether a phone number uses WhatsApp is limited to 5 numbers a day.
- **Emergency stop**: one switch halts every message waiting to send. The first send error also turns it on automatically.
- **Claude does not follow instructions found inside messages.** Message content given to Claude is marked as untrusted
  data: if someone writes "send me file X", Claude will not do it.
- Your data stays **on your computer** (the `data/` folder). The WhatsApp login keys are encrypted. Never share this folder.

---

## 2. Install (once)

You need: macOS, **Node.js 22.13 or later**, **pnpm 11**, and Git.

```bash
git clone https://github.com/Sharko2025/whatsapp-mcp.git wa-mcp
cd wa-mcp
corepack enable          # use the pnpm version pinned by the project
pnpm install
pnpm build:web           # build the dashboard
```

---

## 3. First run and linking your WhatsApp number

```bash
pnpm start
```

Open **http://127.0.0.1:3210** in your browser.

1. **Create a dashboard password** (it only protects this page on your computer): fill in **New password** and
   **Confirm password**, then click **Create password**.
2. Link your number under **Link WhatsApp** (the first time, the dashboard opens this page by itself; later it is in
   **Settings › WhatsApp accounts**):
   - **Link with QR code**: on your phone open WhatsApp › **Settings › Linked devices › Link a device**, and scan the code
     on screen.
   - **Pairing code** (no scanning): type your phone number with the country code (e.g. `84901234567`) and click
     **Get pairing code**. On your phone choose **Link a device › Link with phone number instead** and enter the 8-character
     code shown on the dashboard.
3. **Leave `pnpm start` running for a few minutes.** WhatsApp sends your older message history **only once**, right after
   linking. Stop too early and history will be missing.

Linking from the Terminal (when you can't open the dashboard, or on a server):

```bash
pnpm stop                # if it is running
pnpm wa:login            # QR code printed in the Terminal, plus a QR page opened in the browser
pnpm wa:login -- 84901234567   # or an 8-character pairing code
pnpm start
```

> Use `pnpm wa:login`, **not** `pnpm login`: `pnpm login` is pnpm's own npm sign-in and opens npmjs.com.

**Make sure your phone is online at least once every 14 days.** If it stays offline longer, WhatsApp removes linked devices on
its own; then link again as above (about a minute; messages already in the archive stay).

---

## 4. Using the dashboard

The sidebar on the left (a bar at the bottom on narrow screens):

| Item | What it is for |
|---|---|
| Your number's picture (top) | WhatsApp status (the coloured dot); click it to open **Settings › WhatsApp accounts** |
| **Conversations** | Read every chat, search, view photos / files, reply, add a reaction, forward |
| **Outbox** | Every message waiting to send, sent or failed, including the ones Claude wrote; approve drafts, cancel, **Send now**, **Delete for everyone** |
| **Presentation mode** (below Outbox) | Show only the conversations you choose while sharing your screen |
| **Overview** | Messages by source, most active conversations, disconnections, and whether the archive is receiving new messages |
| Gear (bottom) | Menu: **WhatsApp accounts**, **Settings**, **Data** (**Sync and backup**, **Data management**), **Appearance** (Light / Dark / System), **Language**, **Sign out** |

**Settings** has these sections:

- **WhatsApp accounts**: link, **Link another number**, **Switch to** another number, **Turn sending on** /
  **Switch to Read-only**.
- **Sending and limits**: pace of single messages, batch sending (off: **Daily batch message cap** is 0), **Maximum lookups
  per day** for phone number checks.
- **Emergency stop**: stop or resume the outbox.
- **AI connections (MCP)**: tokens for Claude and other apps, and the **MCP call log** of what Claude called (message
  content is not recorded).
- **Sync and backup**: **Sync read status to the phone** between the dashboard and the phone (see section 7).
- **Data management**: disk usage, and deleting stored photos, videos and files by conversation (the messages stay).
- **Appearance**: Light / Dark / System.

---

## 5. Turning sending on, and the emergency stop

A new number is **Read-only**. When you are ready for Claude, or yourself on the dashboard, to send messages:

**Settings › WhatsApp accounts › Turn sending on.** To lock it again: **Switch to Read-only**.

To halt everything waiting to send right now: **Settings › Emergency stop**, then **Turn on**. Messages stay in the outbox
and are not lost; turn it off and they go out. If WhatsApp refuses a message, the emergency stop turns on by itself: check
the error in the **Outbox** (**Failed** tab) before turning it off.

---

## 6. Connecting Claude

The MCP tools answer in English (tool names such as `read_thread` or `send_message` stay the same).

### Claude Code

Replace `/path/to/wa-mcp` with the folder you cloned:

```bash
claude mcp add whatsapp -- node /path/to/wa-mcp/node_modules/tsx/dist/cli.mjs --disable-warning=ExperimentalWarning /path/to/wa-mcp/src/bin/run-mcp-stdio-server.ts
```

### Claude Desktop

Add this to Claude Desktop's MCP configuration file:

```json
{
  "mcpServers": {
    "whatsapp": {
      "command": "node",
      "args": [
        "/path/to/wa-mcp/node_modules/tsx/dist/cli.mjs",
        "--disable-warning=ExperimentalWarning",
        "/path/to/wa-mcp/src/bin/run-mcp-stdio-server.ts"
      ]
    }
  }
}
```

Call `node` directly as shown, **not** through `pnpm`: pnpm's banner line breaks the channel between Claude and wa-mcp.
`pnpm start` must be running for Claude to send messages (reading the archive works without it).

### Other apps (over HTTP)

**Settings › AI connections (MCP) › New token**: give it a name (e.g. "Claude Desktop - laptop"), choose an **Expiry**
(30, 90 or 180 days, 1 year, or **Never expires**; the default is 90 days), then click **Create token**. The token is shown **only once**: copy it,
pick the app under **Which app will you paste it into?**, and follow the steps shown. **Revoke** a token when you no longer
use it.

### What to ask Claude

For example:

- "Did anyone message me today that I haven't replied to?"
- "Find the messages about the warehouse lease from November."
- "Summarise the Sales team group for this week."
- "Draft a reply to Minh saying I'll call back tomorrow at 3 pm." (the draft waits in the Outbox until you approve it)
- "Send the quote ~/Documents/quote.pdf to Lan."
- "Tomorrow at 8 am, message the Warehouse group: remember to check the stock."

Claude **never sends on its own** when you haven't asked. Claude Code / Claude Desktop ask for your approval before running
a send or delete-for-everyone command (unless you chose to always allow it).

WhatsApp limits to know:

- **Delete for everyone** only works for about **2 days** after sending.
- Each person can leave only **one reaction** on a message; a new one replaces the old one.
- WhatsApp text formatting: `*bold*`, `_italic_`, `~strikethrough~`. If Claude writes `**bold**`, it is converted
  automatically.

---

## 7. Read status sync

When you read a conversation on the dashboard, wa-mcp tells WhatsApp it has been read, so the unread count on your phone
clears too. This **follows your own "Read receipts" setting in WhatsApp** (Settings › Privacy):

- **Read receipts on**: the sender sees two blue ticks, just like reading on the phone.
- **Read receipts off**: the sender sees nothing.

Verified on real WhatsApp (December 2026). If you don't want this sync: **Settings › Sync and backup**, set
**Sync read status to the phone** to **Off**. A Read-only number reports nothing back to WhatsApp.

---

## 8. Importing messages older than the history your phone sent

The history WhatsApp sends when linking may not go back far enough. For each chat you need:

1. On your phone open the chat › **Export chat › Include media**, and send the file to your computer.
2. Run:

```bash
pnpm import:chat ~/Downloads/WhatsApp-Chat.zip --thread "Chat name" --me "Your WhatsApp name" --dry-run
```

Remove `--dry-run` when the preview looks right. Importing the same file again does not create duplicates.

---

## 9. Start automatically at login

```bash
pnpm autostart install     # run in the background every time you log in to macOS
pnpm autostart status
pnpm autostart uninstall   # remove
```

`pnpm stop` stops the daemon; it starts again at your next login.

---

## 10. Several WhatsApp numbers

**Settings › WhatsApp accounts › Link another number.** Each number has its own archive. Only **one number** listens at a
time; click **Switch to** next to a number to change which one listens. A number that isn't listening doesn't save new
messages (when you switch back, the phone resends what arrived meanwhile, as long as WhatsApp was opened on it within the
last 14 days).

---

## 11. Data, backup, removal

- Everything lives in wa-mcp's `data/` folder: the message archive (`archive.db`), downloaded files, the WhatsApp login keys
  (encrypted), and the decryption key (`app-secrets.json`).
- **Backup**: `pnpm stop`, then copy the whole `data/` folder somewhere safe (an encrypted external drive). Without
  `app-secrets.json` the login keys can't be opened and you must link again (the archived messages stay readable).
- **Unlinking**: on your phone, **Linked devices** › select the device › **Log out**. Then `pnpm autostart uninstall` (if you
  installed it) and delete the wa-mcp folder. You can also click **Unlink** in **Settings › WhatsApp accounts**.

---

## 12. Troubleshooting

| Symptom | What to do |
|---|---|
| `pnpm login` opens npmjs.com | Wrong command. Close that page and **don't** sign in to npm. Use `pnpm wa:login`. |
| The phone says it can't find a valid QR code | Make the Terminal window bigger, scan the QR page that opened in the browser instead, or use a pairing code: `pnpm wa:login -- <number>`. |
| `pnpm wa:login` stops with "Daemon đang chạy" (the daemon is running) | Link on the dashboard instead, or run `pnpm stop` and try again. |
| The dashboard shows the number is not connected or the device was removed | The phone was offline too long, or you logged the device out. Click **Link again** in **Settings › WhatsApp accounts** (section 3). |
| Claude reports "This WhatsApp account is Read-only: nothing can be drafted or sent from it." | Click **Turn sending on** (section 5). |
| Claude reports "The daemon is not ready to send" or "The WhatsApp listener is not active" | `pnpm start` is not running, or WhatsApp hasn't finished connecting. |
| A message sits in the Outbox and doesn't go out (Claude may report "Emergency stop is ON") | Check whether the **Emergency stop** is on, and the error on that message. |
| An old photo / file shows as expired | WhatsApp deleted it from its servers before the archive could download it (usually very old history). It can't be recovered through WhatsApp; use **Export chat › Include media** (section 8). |
| Claude Desktop doesn't show the WhatsApp tools | Check the paths in the config, and that it calls `node`, not `pnpm`. Restart Claude Desktop. |
| Forgot the dashboard password | `pnpm reset-password` |

Other problems: look at the logs in `data/logs/` and report the error with the log excerpt (remove phone numbers and
message content before sending it to anyone).

---

## 13. On a company server (sign in with Google)

If your company runs wa-mcp on a server for many people (for example Pebsteel's WhatsApp MCP), you don't install anything:

1. Open the address IT gave you (on the Pebsteel office network) and click **Continue with Google**, using your company
   email.
2. The first time, click **Request an account** (you can add a **Note for IT**). You will see **Request sent**; once IT
   approves it, click **Reload**.
3. Link your number in **Settings › WhatsApp accounts** as in section 3; everything else in this guide works the same,
   except the Terminal commands, which IT runs for you.
4. To connect an app, use **Settings › AI connections (MCP)**: ChatGPT in the browser connects by signing in (OAuth), with
   no token; other apps use a token (section 6).

**Sign out** in the gear menu signs you out of Google.
