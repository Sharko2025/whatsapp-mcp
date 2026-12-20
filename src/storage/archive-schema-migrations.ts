/**
 * Các bước nâng schema, chạy theo thứ tự, mỗi bước một lần (theo `PRAGMA user_version`).
 * Đã phát hành bước nào thì KHÔNG sửa nữa, chỉ thêm bước mới.
 *
 * Bước 1 là lược đồ cuối của zalo-mcp (gộp 20+ bước của nó thành một), bỏ các bảng/cột chỉ Zalo dùng
 * (xin lại link media, tra số điện thoại, đồng bộ điện thoại, sticker, bình chọn Zalo) và thêm phần WhatsApp:
 * - `messages.extras_json`: phần hiển thị đã chuẩn hóa lúc ghi (album, thẻ link, danh thiếp, trích dẫn, nhắc tên,
 *   định dạng chữ, video, vị trí, bình chọn) - đọc ra không cần hiểu JSON gốc của Baileys;
 * - `messages.source`: `history_sync` (lịch sử điện thoại gửi khi liên kết) và `import` (nhập từ WhatsApp Desktop / file
 *   "Xuất đoạn chat") thay cho `old_messages` / `mobile_sync` của zalo-mcp;
 * - `wa_lid_map`: WhatsApp có hai loại mã cho một người (số điện thoại `@s.whatsapp.net` và mã ẩn danh `@lid`);
 *   kho dùng mã số điện thoại khi biết, bảng này nhớ cặp LID -> số để gộp đúng hội thoại.
 *
 * Quy ước: mọi cột thời gian là chuỗi ISO UTC có hậu tố Z (`toISOString()`).
 */
export const ARCHIVE_MIGRATIONS: readonly string[] = [
  // 1: lược đồ đầu tiên của wa-mcp
  `
  CREATE TABLE meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE threads (
    thread_id          TEXT NOT NULL,
    thread_type        TEXT NOT NULL CHECK (thread_type IN ('user', 'group')),
    name               TEXT,
    -- 1 = người này có trong danh bạ điện thoại (hoặc nhóm mình đang ở): cổng gửi chỉ cho gửi tới hội thoại đã có
    is_friend          INTEGER NOT NULL DEFAULT 0,
    last_message_at    TEXT,
    updated_at         TEXT NOT NULL,
    avatar_url         TEXT,
    member_count       INTEGER,
    pinned_at          TEXT,
    last_read_at       TEXT,
    marked_unread_at   TEXT,
    seen_requested_at  TEXT,
    seen_sent_at       TEXT,
    -- Hỏi WhatsApp tên / ảnh nhóm (groupMetadata): lần hỏi gần nhất + số lần trượt liên tiếp
    name_lookup_at       TEXT,
    name_lookup_attempts INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (thread_id, thread_type)
  );
  CREATE INDEX threads_last_message ON threads (last_message_at DESC);
  CREATE INDEX threads_seen_requested ON threads (seen_requested_at) WHERE seen_requested_at IS NOT NULL;

  -- alias = tên lưu trong danh bạ điện thoại (hiện thay tên tự đặt); display_name = tên người đó tự đặt (pushName)
  CREATE TABLE contacts (
    user_id      TEXT PRIMARY KEY,
    display_name TEXT,
    avatar_url   TEXT,
    alias        TEXT,
    updated_at   TEXT NOT NULL,
    -- Hỏi WhatsApp ảnh đại diện: lần hỏi gần nhất + số lần trượt liên tiếp
    lookup_at       TEXT,
    lookup_attempts INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE wa_lid_map (
    lid        TEXT PRIMARY KEY,
    pn         TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX wa_lid_map_pn ON wa_lid_map (pn);

  CREATE TABLE group_members (
    group_id TEXT NOT NULL,
    user_id  TEXT NOT NULL,
    position INTEGER NOT NULL,
    PRIMARY KEY (group_id, user_id)
  );
  CREATE INDEX group_members_user ON group_members (user_id, position);

  -- msg_id = key.id của WhatsApp (ngẫu nhiên, duy nhất); cli_msg_id không dùng (để trống), giữ cho mã dùng chung
  CREATE TABLE messages (
    id           INTEGER PRIMARY KEY,
    msg_id       TEXT NOT NULL UNIQUE,
    cli_msg_id   TEXT,
    thread_id    TEXT NOT NULL,
    thread_type  TEXT NOT NULL CHECK (thread_type IN ('user', 'group')),
    sender_id    TEXT NOT NULL,
    sender_name  TEXT,
    is_self      INTEGER NOT NULL,
    msg_type     TEXT NOT NULL,
    text         TEXT NOT NULL DEFAULT '',
    quote_msg_id TEXT,
    sent_at      TEXT NOT NULL,
    received_at  TEXT NOT NULL,
    source       TEXT NOT NULL CHECK (source IN ('live', 'history_sync', 'journal_replay', 'import')),
    recalled_at  TEXT,
    edited_at    TEXT,
    extras_json  TEXT,
    raw_json     TEXT NOT NULL
  );
  CREATE INDEX messages_msg_type ON messages (msg_type);
  CREATE INDEX messages_sender ON messages (sender_id);
  CREATE INDEX messages_sent_at ON messages (sent_at);
  CREATE INDEX messages_source ON messages (source);
  CREATE INDEX messages_thread_cli ON messages (thread_id, cli_msg_id);
  CREATE INDEX messages_thread_time ON messages (thread_id, thread_type, sent_at, id);

  CREATE VIRTUAL TABLE messages_fts USING fts5 (body, tokenize = 'unicode61 remove_diacritics 2');

  -- remote_url: khóa của file trong tin (directPath của WhatsApp, hoặc "wa:<msgId>:<số thứ tự>"); tải + giải mã
  -- bằng mediaKey nằm trong raw_json của tin
  CREATE TABLE attachments (
    id              INTEGER PRIMARY KEY,
    msg_id          TEXT NOT NULL REFERENCES messages (msg_id),
    kind            TEXT NOT NULL CHECK (kind IN ('photo', 'video', 'file', 'voice', 'gif', 'sticker')),
    remote_url      TEXT NOT NULL,
    file_name       TEXT,
    declared_size   INTEGER,
    status          TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'downloading', 'done', 'failed', 'too_large', 'blocked_host', 'removed', 'expired')),
    local_path      TEXT,
    sha256          TEXT,
    size_bytes      INTEGER,
    mime            TEXT,
    attempts        INTEGER NOT NULL DEFAULT 0,
    last_error      TEXT,
    next_attempt_at TEXT,
    created_at      TEXT NOT NULL,
    fetched_at      TEXT,
    removed_at      TEXT,
    UNIQUE (msg_id, remote_url)
  );
  CREATE INDEX attachments_fetched ON attachments (fetched_at);
  CREATE INDEX attachments_local_path ON attachments (local_path) WHERE local_path IS NOT NULL;
  CREATE INDEX attachments_queue ON attachments (status, next_attempt_at);

  CREATE TABLE message_recalls (
    msg_id      TEXT PRIMARY KEY,
    thread_id   TEXT NOT NULL,
    recalled_by TEXT NOT NULL,
    recalled_at TEXT NOT NULL,
    raw_json    TEXT NOT NULL
  );

  CREATE TABLE deleted_messages (
    msg_id     TEXT PRIMARY KEY,
    thread_id  TEXT NOT NULL,
    deleted_at TEXT NOT NULL
  );

  -- WhatsApp: mỗi người chỉ một cảm xúc trên một tin (thả cái mới thay cái cũ, chuỗi rỗng = gỡ).
  -- action_id = mã người thả, nên mỗi (tin, người) chỉ một dòng
  CREATE TABLE message_reaction_taps (
    msg_id      TEXT NOT NULL,
    action_id   TEXT NOT NULL,
    reactor_id  TEXT NOT NULL,
    icon        TEXT NOT NULL,
    reacted_at  TEXT NOT NULL,
    thread_id   TEXT NOT NULL,
    thread_type TEXT NOT NULL CHECK (thread_type IN ('user', 'group')),
    PRIMARY KEY (msg_id, action_id)
  );
  CREATE INDEX message_reaction_taps_reactor ON message_reaction_taps (msg_id, reactor_id, reacted_at);

  CREATE TABLE reaction_requests (
    id           INTEGER PRIMARY KEY,
    msg_id       TEXT NOT NULL,
    cli_msg_id   TEXT,
    thread_id    TEXT NOT NULL,
    thread_type  TEXT NOT NULL CHECK (thread_type IN ('user', 'group')),
    icon         TEXT NOT NULL,
    requested_at TEXT NOT NULL,
    done_at      TEXT,
    error        TEXT
  );
  CREATE INDEX reaction_requests_pending ON reaction_requests (id) WHERE done_at IS NULL AND error IS NULL;

  CREATE TABLE outbox (
    id                    INTEGER PRIMARY KEY,
    thread_id             TEXT NOT NULL,
    thread_type           TEXT NOT NULL CHECK (thread_type IN ('user', 'group')),
    text                  TEXT NOT NULL,
    mode                  TEXT NOT NULL DEFAULT 'single' CHECK (mode IN ('single', 'batch')),
    batch_id              TEXT,
    not_before            TEXT,
    status                TEXT NOT NULL CHECK (status IN
                          ('draft', 'approved', 'sending', 'sent', 'failed', 'cancelled', 'rejected')),
    created_by            TEXT NOT NULL CHECK (created_by IN ('mcp', 'cli', 'dashboard')),
    note                  TEXT,
    created_at            TEXT NOT NULL,
    approved_at           TEXT,
    sending_started_at    TEXT,
    finished_at           TEXT,
    sent_msg_id           TEXT,
    error                 TEXT,
    attempts              INTEGER NOT NULL DEFAULT 0,
    deferred_until        TEXT,
    mentions_json         TEXT,
    recall_requested_at   TEXT,
    recalled_at           TEXT,
    recall_error          TEXT,
    reply_quote_json      TEXT,
    forward_of_message_id INTEGER,
    files_json            TEXT,
    styles_json           TEXT
  );
  CREATE INDEX outbox_attempts ON outbox (mode, sending_started_at);
  CREATE INDEX outbox_finished ON outbox (status, finished_at);
  CREATE INDEX outbox_recall_pending ON outbox (recall_requested_at)
    WHERE recall_requested_at IS NOT NULL AND recalled_at IS NULL AND recall_error IS NULL;
  CREATE INDEX outbox_status ON outbox (status, not_before);

  CREATE TABLE send_control (
    id          INTEGER PRIMARY KEY CHECK (id = 1),
    killed      INTEGER NOT NULL DEFAULT 0,
    kill_reason TEXT,
    changed_at  TEXT NOT NULL
  );

  CREATE TABLE connection_events (
    id     INTEGER PRIMARY KEY,
    at     TEXT NOT NULL,
    kind   TEXT NOT NULL CHECK (kind IN ('login', 'connected', 'closed', 'error', 'gave_up', 'stopped', 'logged_out')),
    code   INTEGER,
    detail TEXT
  );
  CREATE INDEX connection_events_at ON connection_events (at);

  -- Mỗi lượt lấy bù (WhatsApp: mỗi đợt lịch sử điện thoại gửi khi liên kết / khi nối lại)
  CREATE TABLE backfill_runs (
    id          INTEGER PRIMARY KEY,
    queue       TEXT NOT NULL,
    started_at  TEXT NOT NULL,
    finished_at TEXT NOT NULL,
    pages       INTEGER NOT NULL,
    items       INTEGER NOT NULL,
    outcome     TEXT NOT NULL CHECK (outcome IN ('complete', 'incomplete', 'new_session')),
    detail      TEXT
  );
  CREATE INDEX backfill_runs_started ON backfill_runs (started_at);

  -- Tra số điện thoại có dùng WhatsApp không (onWhatsApp): trần rất thấp vì là dấu hiệu bị khóa số đã biết
  CREATE TABLE phone_lookups (
    phone           TEXT PRIMARY KEY,
    status          TEXT NOT NULL CHECK (status IN ('pending', 'found', 'not_on_whatsapp', 'failed')),
    user_id         TEXT,
    result_message  TEXT,
    attempts        INTEGER NOT NULL DEFAULT 0,
    requested_at    TEXT NOT NULL,
    last_attempt_at TEXT,
    checked_at      TEXT
  );
  CREATE INDEX phone_lookups_queue ON phone_lookups (status, requested_at);
  `,
  // 2: hội thoại đã lưu trữ trên điện thoại (WhatsApp đồng bộ cờ này): danh sách chính ẩn, xem ở mục "Đã lưu trữ"
  `
  ALTER TABLE threads ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
  `,
];
