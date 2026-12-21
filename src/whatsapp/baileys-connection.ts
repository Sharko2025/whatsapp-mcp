import fs from "node:fs";
import type { Logger } from "pino";
import qrcode from "qrcode-generator";
import makeWASocket, {
  assertMediaContent,
  bindWaitForEvent,
  Browsers,
  BufferJSON,
  decryptMediaRetryData,
  DisconnectReason,
  downloadMediaMessage,
  encryptMediaRetryRequest,
  getContentType,
  getMediaKeys,
  getUrlFromDirectPath,
  normalizeMessageContent,
  fetchLatestWaWebVersion,
  initAuthCreds,
  makeCacheableSignalKeyStore,
  proto,
  type AuthenticationCreds,
  type AuthenticationState,
  type GroupMetadata,
  type SignalDataSet,
  type SignalDataTypeMap,
  type WAMessage,
  type WAMessageKey,
  type WASocket,
} from "baileys";
import { EncryptedAuthStore, removeAuthFile } from "./encrypted-auth-store.js";
import { chatStatesFromChats } from "./chat-states.js";
import { downloadWithReupload, withParticipantInKey, type ReuploadPacer } from "./media-reupload.js";
import { chooseMediaKey, sha256Base64 } from "./media-retry-keys.js";
import { bareJid, isLidJid, jidUser, phoneToJid } from "./jid.js";
import {
  WhatsAppLoggedOutError,
  type LinkEvent,
  type MediaDownload,
  type SendMediaInput,
  type SendResult,
  type SendTextInput,
  type WaContact,
  type WaEvent,
  type WaGroupMetadata,
  type WaKey,
  type WhatsAppConnection,
  type WhatsAppConnector,
  type LinkedDevice,
} from "./whatsapp-port.js";
import { sessionT } from "../i18n/server-text.js";

/** Giữ tối đa chừng này sự kiện tới trước khi listener gắn (một lần đồng bộ lịch sử là vài chục sự kiện) */
/** Giãn nhịp xin điện thoại gửi lại file cũ: giống người bấm xem ảnh cũ, không dội hàng trăm yêu cầu */
const REUPLOAD_MIN_INTERVAL_MS = 8_000;
/** Chờ điện thoại trả lời yêu cầu gửi lại file (dưới hạn 2 phút của hàng đợi) */
const MEDIA_RETRY_WAIT_MS = 90_000;
/** Bản mã hóa tải về để chọn khóa giữ trong bộ nhớ: file lớn hơn thì bỏ bước chọn */
const MEDIA_KEY_PROBE_MAX_BYTES = 64 * 1024 * 1024;
const MAX_EARLY_EVENTS = 20_000;
/** Liên kết xong: chờ Baileys ghi nốt khóa trước khi đóng file khóa */
const LINK_SETTLE_MS = 1500;

/**
 * Cổng WhatsApp thật trên Baileys (gói `baileys` chính thức của WhiskeySockets, ghim đúng phiên bản).
 *
 * - Khóa đăng nhập: `EncryptedAuthStore` (SQLite, mỗi giá trị mã hóa AES-256-GCM).
 * - Một `BaileysSession` = một thiết bị liên kết; Baileys thay socket mỗi lần nối lại, phiên giữ một đối tượng ổn định
 *   cho daemon (như `API` của zca-js) và tự nối lại khi rớt (giãn dần), TRỪ khi bị hủy liên kết (401), bị thiết bị
 *   khác thay chỗ (440) hay bị cấm (403).
 * - `markOnlineOnConnect: false`: thiết bị liên kết không báo "đang trực tuyến", để điện thoại vẫn nhận thông báo.
 * - `syncFullHistory: true` + trình duyệt Desktop: xin điện thoại gửi nhiều lịch sử nhất có thể lúc liên kết.
 */

type BaileysLogger = Parameters<typeof makeWASocket>[0]["logger"];

/** JSON thuần (Buffer -> base64) để ghi nhật ký / kho */
export const toPlainJson = <T>(v: T): unknown => JSON.parse(JSON.stringify(v, BufferJSON.replacer));
/** Ngược lại: JSON thuần -> đối tượng Baileys (base64 -> Buffer) */
export const fromPlainJson = <T>(v: unknown): T => JSON.parse(JSON.stringify(v), BufferJSON.reviver) as T;

function authStateFrom(store: EncryptedAuthStore): { state: AuthenticationState; saveCreds: () => void } {
  const savedCreds = store.get("creds", "creds");
  const creds: AuthenticationCreds = savedCreds ? (JSON.parse(savedCreds, BufferJSON.reviver) as AuthenticationCreds) : initAuthCreds();
  const state: AuthenticationState = {
    creds,
    keys: {
      get: <T extends keyof SignalDataTypeMap>(type: T, ids: string[]) => {
        const found = store.getMany(type, ids);
        const out: { [id: string]: SignalDataTypeMap[T] } = {};
        for (const [id, json] of found) {
          let value = JSON.parse(json, BufferJSON.reviver) as unknown;
          if (type === "app-state-sync-key" && value) value = proto.Message.AppStateSyncKeyData.fromObject(value as Record<string, unknown>);
          out[id] = value as SignalDataTypeMap[T];
        }
        return out;
      },
      set: (data: SignalDataSet) => {
        const entries: Array<{ type: string; id: string; value: string | null }> = [];
        for (const type of Object.keys(data) as Array<keyof SignalDataSet>) {
          const byId = data[type] ?? {};
          for (const id of Object.keys(byId)) {
            const v = (byId as Record<string, unknown>)[id];
            entries.push({ type, id, value: v == null ? null : JSON.stringify(v, BufferJSON.replacer) });
          }
        }
        store.setMany(entries);
      },
      clear: () => store.clear(),
    },
  };
  return { state, saveCreds: () => store.setMany([{ type: "creds", id: "creds", value: JSON.stringify(state.creds, BufferJSON.replacer) }]) };
}

function closeCodeOf(lastDisconnect: unknown): number | null {
  const err = (lastDisconnect as { error?: { output?: { statusCode?: unknown } } } | undefined)?.error;
  const code = err?.output?.statusCode;
  return typeof code === "number" ? code : null;
}
function closeMessageOf(lastDisconnect: unknown): string | null {
  const err = (lastDisconnect as { error?: { message?: unknown } } | undefined)?.error;
  return typeof err?.message === "string" ? err.message : null;
}

/** Không nối lại tự động: bị hủy liên kết, bị thiết bị / phiên khác thay chỗ, bị cấm */
const FATAL_CODES = new Set<number>([DisconnectReason.loggedOut, DisconnectReason.connectionReplaced, DisconnectReason.forbidden, DisconnectReason.multideviceMismatch]);
const CLIENT_OUTDATED = 405;

export type BaileysOptions = {
  log: Logger;
  /** Tin gốc theo key (từ kho) - Baileys cần để gửi lại khi người nhận báo không giải mã được */
  getMessage?: (key: WaKey) => unknown | undefined;
  reconnectBaseMs?: number;
  reconnectMaxMs?: number;
  /** Mức log của Baileys (mặc định warn - Baileys rất ồn) */
  baileysLogLevel?: string;
};

class BaileysSession implements WhatsAppConnection {
  selfJid = "";
  selfLid: string | null = null;
  selfName: string | null = null;
  private sock: WASocket | null = null;
  private open = false;
  private stopped = false;
  private handlers = new Set<(e: WaEvent) => void>();
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryAt: string | null = null;
  private lastClose: { code: number | null; reason: string | null } = { code: null, reason: null };
  private attempt = 0;
  private outdatedRetried = false;
  private version: [number, number, number] | undefined;
  private readonly groupCache = new Map<string, { at: number; meta: GroupMetadata }>();
  private readonly auth: { state: AuthenticationState; saveCreds: () => void };
  private firstOpen: { resolve: () => void; reject: (e: Error) => void } | null = null;

  constructor(
    private readonly store: EncryptedAuthStore,
    private readonly o: BaileysOptions,
  ) {
    this.auth = authStateFrom(store);
  }

  /** Mở socket đầu tiên; trả khi đã mở, lỗi khi bị hủy liên kết / lỗi chết */
  start(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.firstOpen = { resolve, reject };
      this.createSocket();
    });
  }

  /** Sự kiện tới khi chưa ai nghe (xem WhatsAppConnection.onEvent) */
  private early: WaEvent[] = [];

  private emit(e: WaEvent): void {
    if (this.handlers.size === 0) {
      if (this.early.length < MAX_EARLY_EVENTS) this.early.push(e);
      else if (this.early.length === MAX_EARLY_EVENTS) this.o.log.warn({ max: MAX_EARLY_EVENTS }, "Quá nhiều sự kiện tới trước khi listener gắn - bỏ phần sau");
      return;
    }
    for (const h of [...this.handlers]) {
      try {
        h(e);
      } catch (err) {
        this.o.log.error({ err, type: e.type }, "Lỗi trong bộ nghe sự kiện WhatsApp");
      }
    }
  }

  private createSocket(): void {
    if (this.stopped) return;
    const blog = this.o.log.child({ part: "baileys" });
    blog.level = this.o.baileysLogLevel ?? "warn";
    const sock = makeWASocket({
      auth: { creds: this.auth.state.creds, keys: makeCacheableSignalKeyStore(this.auth.state.keys, blog as unknown as BaileysLogger) },
      logger: blog as unknown as BaileysLogger,
      browser: Browsers.macOS("Desktop"),
      syncFullHistory: true,
      markOnlineOnConnect: false,
      ...(this.version ? { version: this.version } : {}),
      getMessage: async (key) => {
        const m = this.o.getMessage?.({ remoteJid: key.remoteJid ?? "", id: key.id ?? "", fromMe: key.fromMe ?? false, participant: key.participant ?? null });
        return m ? (fromPlainJson<WAMessage>(m).message ?? undefined) : undefined;
      },
      cachedGroupMetadata: async (jid) => {
        const c = this.groupCache.get(jid);
        return c && Date.now() - c.at < 5 * 60_000 ? c.meta : undefined;
      },
    });
    this.sock = sock;
    const ev = sock.ev;

    ev.on("creds.update", () => this.auth.saveCreds());
    ev.on("connection.update", (u) => {
      if (u.connection === "open") {
        this.open = true;
        this.attempt = 0;
        this.retryAt = null;
        const me = this.auth.state.creds.me;
        this.selfJid = me?.id ? bareJid(me.id) : this.selfJid;
        this.selfLid = me?.lid ? bareJid(me.lid) : this.selfLid;
        this.selfName = me?.name ?? me?.verifiedName ?? this.selfName;
        this.emit({ type: "connection", state: "open" });
        this.firstOpen?.resolve();
        this.firstOpen = null;
      } else if (u.connection === "close") {
        this.open = false;
        const code = closeCodeOf(u.lastDisconnect);
        const reason = closeMessageOf(u.lastDisconnect);
        this.lastClose = { code, reason };
        const loggedOut = code === DisconnectReason.loggedOut;
        this.emit({ type: "connection", state: "closed", closeCode: code, closeReason: reason, loggedOut });
        if (this.firstOpen && (loggedOut || (code !== null && FATAL_CODES.has(code)))) {
          this.firstOpen.reject(loggedOut ? new WhatsAppLoggedOutError() : new Error(sessionT().t("connectionRefused", { code: code ?? "?", detail: reason ?? "" })));
          this.firstOpen = null;
          return;
        }
        this.scheduleReconnect(code);
      } else if (u.connection === "connecting") {
        this.emit({ type: "connection", state: "connecting" });
      }
    });
    ev.on("messages.upsert", ({ messages, type }) => this.emit({ type: "messages", messages: messages.map(toPlainJson), upsertType: type === "notify" ? "notify" : "append" }));
    ev.on("messaging-history.set", (h) =>
      this.emit({
        type: "history",
        messages: h.messages.map(toPlainJson),
        contacts: h.contacts.map(toWaContact),
        chats: h.chats.map(toPlainJson),
        lidPnMappings: (h.lidPnMappings ?? []).map((m) => ({ lid: m.lid, pn: m.pn })),
        isLatest: h.isLatest === true,
        progress: h.progress ?? null,
        syncType: typeof h.syncType === "number" ? h.syncType : null,
      }),
    );
    ev.on("messages.update", (updates) => {
      const useful = updates.filter((u) => u.update.message || (u.update.messageStubType !== undefined && u.update.messageStubType !== null));
      if (useful.length) this.emit({ type: "message_updates", updates: useful.map(toPlainJson) });
      // Biên nhận "đã xem" của thiết bị mình (read-self): tin người khác gửi (fromMe false) chuyển sang READ / PLAYED
      const ownReads = updates.filter((u) => u.key.fromMe === false && typeof u.update.status === "number" && u.update.status >= proto.WebMessageInfo.Status.READ && u.key.id && u.key.remoteJid);
      if (ownReads.length) this.emit({ type: "read_marks", marks: ownReads.map((u) => ({ key: toWaKey(u.key), readBy: null })) });
    });
    // Nhóm: Baileys báo biên nhận kèm người xem; kho chỉ lấy khi người xem là mình
    ev.on("message-receipt.update", (rs) => {
      const marks = rs.filter((r) => r.key.fromMe !== true && r.receipt.readTimestamp && r.receipt.userJid && r.key.id && r.key.remoteJid);
      if (marks.length) this.emit({ type: "read_marks", marks: marks.map((r) => ({ key: toWaKey(r.key), readBy: r.receipt.userJid ?? null })) });
    });
    // Đồng bộ trạng thái ứng dụng: đọc / đánh dấu chưa đọc / lưu trữ trên điện thoại
    const onChats = (cs: unknown[]) => {
      const states = chatStatesFromChats(cs.map(toPlainJson)).filter((c) => c.archived !== undefined || c.unreadCount === 0 || c.unreadCount === -1);
      if (states.length) this.emit({ type: "chats", chats: states });
    };
    ev.on("chats.update", (cs) => onChats(cs));
    ev.on("chats.upsert", (cs) => onChats(cs));
    ev.on("messages.delete", (d) => {
      if ("keys" in d) this.emit({ type: "message_deletes", keys: d.keys.map(toWaKey) });
    });
    ev.on("messages.reaction", (rs) => this.emit({ type: "reactions", reactions: rs.map((r) => ({ key: toWaKey(r.key), reaction: toPlainJson(r.reaction) })) }));
    ev.on("contacts.upsert", (cs) => this.emit({ type: "contacts", contacts: cs.map(toWaContact) }));
    ev.on("contacts.update", (cs) => this.emit({ type: "contacts", contacts: cs.filter((c) => c.id).map((c) => toWaContact(c as { id: string })) }));
    ev.on("groups.upsert", (gs) => this.emit({ type: "groups", groups: gs.map(toWaGroup) }));
    ev.on("groups.update", (gs) => this.emit({ type: "groups", groups: gs.filter((g) => g.id).map((g) => toWaGroup(g as GroupMetadata)) }));
    ev.on("group-participants.update", (u) =>
      this.emit({
        type: "group_participants",
        groupId: u.id,
        author: u.authorPn ?? u.author ?? null,
        participants: u.participants.map((p) => (typeof p === "string" ? p : (p.phoneNumber ?? p.id))),
        action: u.action,
      }),
    );
    ev.on("lid-mapping.update", (m) => this.emit({ type: "lid_mappings", mappings: [{ lid: m.lid, pn: m.pn }] }));
  }

  private scheduleReconnect(code: number | null): void {
    if (this.stopped || (code !== null && FATAL_CODES.has(code))) return;
    // "Client outdated": xin bản WhatsApp Web mới nhất rồi thử lại ngay một lần
    if (code === CLIENT_OUTDATED && !this.outdatedRetried) {
      this.outdatedRetried = true;
      void fetchLatestWaWebVersion({})
        .then((v) => {
          this.version = v.version as [number, number, number];
          this.o.log.warn({ version: this.version }, "WhatsApp báo bản client cũ (405) - thử lại với bản WhatsApp Web mới nhất");
        })
        .catch(() => undefined)
        .finally(() => this.createSocket());
      return;
    }
    const base = this.o.reconnectBaseMs ?? 2_000;
    const max = this.o.reconnectMaxMs ?? 5 * 60_000;
    // Baileys báo "cần khởi động lại" (515) ngay sau khi liên kết / đồng bộ: nối lại ngay
    const delay = code === DisconnectReason.restartRequired ? 0 : Math.min(base * 2 ** this.attempt++, max);
    this.retryAt = new Date(Date.now() + delay).toISOString();
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.retryAt = null;
      this.createSocket();
    }, delay);
  }

  onEvent(handler: (e: WaEvent) => void): () => void {
    this.handlers.add(handler);
    const early = this.early.splice(0);
    for (const e of early) this.emit(e);
    return () => this.handlers.delete(handler);
  }

  isOpen(): boolean {
    return this.open;
  }

  retryInfo() {
    return { retryAt: this.retryAt, closeCode: this.open ? null : this.lastClose.code, closeReason: this.open ? null : this.lastClose.reason };
  }

  reconnectNow(): boolean {
    if (!this.retryTimer) return false;
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.retryAt = null;
    this.createSocket();
    return true;
  }

  private live(): WASocket {
    if (!this.open || !this.sock) throw new Error(sessionT().t("notConnected"));
    return this.sock;
  }

  private result(sent: WAMessage | undefined): SendResult {
    return { msgId: sent?.key?.id ?? null, message: sent ? toPlainJson(sent) : null };
  }

  async sendText(input: SendTextInput): Promise<SendResult> {
    const sent = await this.live().sendMessage(input.jid, { text: input.text, ...(input.mentions?.length ? { mentions: input.mentions } : {}) }, input.quoted ? { quoted: fromPlainJson<WAMessage>(input.quoted) } : {});
    return this.result(sent);
  }

  async sendMedia(input: SendMediaInput): Promise<SendResult> {
    const media = { url: input.filePath };
    const common = { ...(input.mentions?.length ? { mentions: input.mentions } : {}) };
    const content =
      input.kind === "image"
        ? { image: media, caption: input.caption, mimetype: input.mime, ...common }
        : input.kind === "video"
          ? { video: media, caption: input.caption, mimetype: input.mime, ...common }
          : input.kind === "audio"
            ? { audio: media, mimetype: input.mime }
            : input.kind === "sticker"
              ? { sticker: media }
              : { document: media, fileName: input.fileName, mimetype: input.mime, caption: input.caption, ...common };
    const sent = await this.live().sendMessage(input.jid, content, input.quoted ? { quoted: fromPlainJson<WAMessage>(input.quoted) } : {});
    return this.result(sent);
  }

  async forward(jid: string, message: unknown): Promise<SendResult> {
    const sent = await this.live().sendMessage(jid, { forward: fromPlainJson<WAMessage>(message) });
    return this.result(sent);
  }

  async react(key: WaKey, emoji: string): Promise<void> {
    await this.live().sendMessage(key.remoteJid, { react: { text: emoji, key: toBaileysKey(key) } });
  }

  async deleteForEveryone(key: WaKey): Promise<void> {
    await this.live().sendMessage(key.remoteJid, { delete: toBaileysKey(key) });
  }

  async readMessages(keys: WaKey[]): Promise<void> {
    await this.live().readMessages(keys.map(toBaileysKey));
  }

  async sendPresence(jid: string, presence: "composing" | "paused"): Promise<void> {
    await this.live().sendPresenceUpdate(presence, jid);
  }

  /** Hai lần xin điện thoại gửi lại file cách nhau ít nhất chừng này (xem media-reupload.ts) */
  private readonly reuploadPacer: ReuploadPacer = { lastAt: 0 };

  async downloadMedia(message: unknown): Promise<MediaDownload> {
    const sock = this.live();
    const msg = fromPlainJson<WAMessage>(message);
    // Không đưa reuploadRequest cho Baileys (nó chỉ xin lại với 404 / 410): tự xin lại với mọi lỗi 4xx, có giãn nhịp
    const stream = await downloadWithReupload({
      message: msg,
      download: (m) => downloadMediaMessage(m, "stream", {}),
      reupload: (m) => this.reuploadAndPickKey(sock, withParticipantInKey(m)),
      pacer: this.reuploadPacer,
      minIntervalMs: REUPLOAD_MIN_INTERVAL_MS,
      trace: (step, outcome) => this.o.log.info({ msgId: msg.key?.id, group: msg.key?.remoteJid?.endsWith("@g.us") ?? false, step, ...outcome }, "Tải media: từng bước"),
    });
    return { stream: stream as AsyncIterable<Uint8Array>, mime: mimeOf(msg) };
  }

  /**
   * Xin điện thoại gửi lại file (như `updateMediaMessage` của Baileys) nhưng giữ cả `messageSecret` của thông báo trả về,
   * rồi tải bản mã hóa mới và chọn khóa có MAC khớp (gốc hay messageSecret - xem media-retry-keys.ts). Không khóa nào khớp
   * thì ném lỗi "MAC không khớp" (nơi gọi đóng hẳn, không xin lại mãi). Log chỉ ghi hash / kích thước, không nội dung.
   */
  private async reuploadAndPickKey(sock: WASocket, original: WAMessage): Promise<WAMessage> {
    const msg = fromPlainJson<WAMessage>(toPlainJson(original));
    const content = assertMediaContent(msg.message);
    const mediaKey = content.mediaKey!;
    const node = encryptMediaRetryRequest(msg.key, mediaKey, sock.authState.creds.me!.id);
    type RetryUpdate = { key: WAMessageKey; media?: { ciphertext: Uint8Array; iv: Uint8Array }; error?: Error };
    let update: RetryUpdate | undefined;
    const waitForUpdate = bindWaitForEvent(sock.ev, "messages.media-update");
    await Promise.all([
      sock.sendNode(node),
      waitForUpdate(async (updates) => {
        update = (updates as RetryUpdate[]).find((u) => u.key.id === msg.key.id);
        return update !== undefined;
      }, MEDIA_RETRY_WAIT_MS),
    ]);
    if (!update || update.error) throw update?.error ?? new Error("Không có trả lời gửi lại file");
    const n = decryptMediaRetryData(update.media!, mediaKey, update.key.id!);
    if (n.result !== proto.MediaRetryNotification.ResultType.SUCCESS) {
      const R = proto.MediaRetryNotification.ResultType;
      const code = n.result === R.NOT_FOUND ? 404 : n.result === R.DECRYPTION_ERROR ? 412 : 418;
      throw Object.assign(new Error(`Media re-upload failed by device (${proto.MediaRetryNotification.ResultType[n.result ?? 0]})`), { output: { statusCode: code } });
    }
    const oldPath = content.directPath;
    content.directPath = n.directPath;
    content.url = getUrlFromDirectPath(n.directPath!);
    const secret = n.messageSecret && n.messageSecret.length ? Buffer.from(n.messageSecret) : null;
    const mediaType = (getContentType(normalizeMessageContent(msg.message)) ?? "").replace("Message", "") as Parameters<typeof getMediaKeys>[1];
    // Tải bản mã hóa (không giải mã) để chọn khóa; file lớn quá thì bỏ bước chọn, dùng khóa gốc
    const res = await fetch(content.url, { headers: { Origin: "https://web.whatsapp.com" } });
    const size = Number(res.headers.get("content-length") ?? 0);
    if (!res.ok || size > MEDIA_KEY_PROBE_MAX_BYTES) {
      await res.body?.cancel();
      this.o.log.info({ msgId: msg.key.id, status: res.status, size, directPathChanged: oldPath !== n.directPath, hasSecret: !!secret }, "Gửi lại file: bỏ bước chọn khóa");
      return msg;
    }
    const enc = new Uint8Array(await res.arrayBuffer());
    const picked = await chooseMediaKey(
      enc,
      [{ name: "original", mediaKey: mediaKey as Uint8Array | string }, ...(secret ? [{ name: "messageSecret", mediaKey: secret as Uint8Array | string }] : [])],
      (k) => getMediaKeys(k, mediaType),
    );
    const fe = content.fileEncSha256 as Uint8Array | string | null | undefined;
    const encHash = fe ? (typeof fe === "string" ? fe : Buffer.from(fe).toString("base64")) : null;
    this.o.log.info(
      {
        msgId: msg.key.id,
        mediaType,
        bytes: enc.length,
        declaredBytes: Number(content.fileLength ?? 0),
        sameEncHash: encHash ? sha256Base64(enc) === encHash : null,
        directPathChanged: oldPath !== n.directPath,
        hasSecret: !!secret,
        picked: picked?.name ?? null,
      },
      "Gửi lại file: chọn khóa",
    );
    if (!picked) throw Object.assign(new Error("MAC không khớp với khóa nào sau khi gửi lại"), { output: { statusCode: 422 }, permanent: true });
    content.mediaKey = typeof picked.mediaKey === "string" ? Buffer.from(picked.mediaKey, "base64") : picked.mediaKey;
    return msg;
  }

  async groupMetadata(jid: string): Promise<WaGroupMetadata> {
    const meta = await this.live().groupMetadata(jid);
    this.groupCache.set(jid, { at: Date.now(), meta });
    return toWaGroup(meta);
  }

  async profilePictureUrl(jid: string): Promise<string | null> {
    return (await this.live().profilePictureUrl(jid, "preview").catch(() => undefined)) ?? null;
  }

  async onWhatsApp(phones: string[]) {
    const jids = phones.map((p) => phoneToJid(p)).filter((j): j is string => !!j);
    const res = (await this.live().onWhatsApp(...jids)) ?? [];
    return phones.map((phone) => {
      const digits = phone.replace(/\D/g, "");
      const hit = res.find((r) => r.jid.startsWith(`${digits}@`));
      return { phone, jid: hit?.exists ? bareJid(hit.jid) : null, exists: hit?.exists === true };
    });
  }

  async readReceiptsEnabled(): Promise<boolean | null> {
    const s = (await this.live().fetchPrivacySettings(true)) as Record<string, unknown>;
    const v = s.readreceipts;
    return v === "all" ? true : v === "none" ? false : null;
  }

  async pnForLid(lid: string): Promise<string | null> {
    if (!isLidJid(lid) || !this.sock) return null;
    const store = (this.sock as unknown as { signalRepository?: { lidMapping?: { getPNForLID(l: string): Promise<string | null> } } }).signalRepository?.lidMapping;
    return (await store?.getPNForLID(lid).catch(() => null)) ?? null;
  }

  close(): void {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.open = false;
    void this.sock?.end(undefined);
    this.store.close();
  }

  async logout(): Promise<void> {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    try {
      await this.sock?.logout();
    } finally {
      this.open = false;
      this.store.close();
    }
  }
}

function toBaileysKey(k: WaKey): WAMessageKey {
  return { remoteJid: k.remoteJid, id: k.id, fromMe: k.fromMe, ...(k.participant ? { participant: k.participant } : {}) };
}

function toWaKey(k: WAMessageKey): WaKey {
  return { remoteJid: k.remoteJid ?? "", id: k.id ?? "", fromMe: k.fromMe === true, participant: k.participant ?? null };
}

function toWaContact(c: { id: string; lid?: string; phoneNumber?: string; name?: string; notify?: string; verifiedName?: string; imgUrl?: string | null }): WaContact {
  return { id: c.id, lid: c.lid ?? null, phoneNumber: c.phoneNumber ?? null, name: c.name ?? null, notify: c.notify ?? null, verifiedName: c.verifiedName ?? null, imgUrl: c.imgUrl ?? null };
}

function toWaGroup(g: GroupMetadata): WaGroupMetadata {
  return {
    id: g.id,
    subject: g.subject ?? null,
    desc: g.desc ?? null,
    size: g.size ?? g.participants?.length ?? null,
    announce: g.announce ?? null,
    restrict: g.restrict ?? null,
    participants: g.participants?.map((p) => ({ id: p.id, phoneNumber: p.phoneNumber ?? null, lid: p.lid ?? null, admin: (p.admin as "admin" | "superadmin" | null | undefined) ?? null })),
  };
}

function mimeOf(m: WAMessage): string | null {
  const c = m.message;
  const inner = c?.documentWithCaptionMessage?.message ?? c?.viewOnceMessageV2?.message ?? c?.ephemeralMessage?.message ?? c;
  return inner?.imageMessage?.mimetype ?? inner?.videoMessage?.mimetype ?? inner?.audioMessage?.mimetype ?? inner?.documentMessage?.mimetype ?? inner?.stickerMessage?.mimetype ?? null;
}

export class BaileysConnector implements WhatsAppConnector {
  constructor(private readonly o: BaileysOptions) {}

  async connect(opts: { authFile: string; keyHex: string; getMessage?: (key: WaKey) => unknown | undefined }): Promise<WhatsAppConnection> {
    if (!fs.existsSync(opts.authFile)) throw new WhatsAppLoggedOutError(sessionT().t("deviceNotLinked"));
    const store = new EncryptedAuthStore(opts.authFile, opts.keyHex);
    if (!store.hasCreds()) {
      store.close();
      throw new WhatsAppLoggedOutError(sessionT().t("deviceNotLinked"));
    }
    const session = new BaileysSession(store, { ...this.o, getMessage: opts.getMessage ?? this.o.getMessage });
    try {
      await session.start();
    } catch (err) {
      session.close();
      throw err;
    }
    return session;
  }

  /**
   * Liên kết thiết bị mới: khóa ghi vào file tạm `<authFile>.linking`; xong (điện thoại xác nhận + WhatsApp báo cần
   * khởi động lại) thì đổi tên thành `authFile` và mở phiên bằng khóa đó.
   */
  link(opts: { authFile: string; keyHex: string; phone?: string; onEvent: (e: LinkEvent) => void }) {
    const linkingFile = `${opts.authFile}.linking`;
    removeAuthFile(linkingFile);
    const store = new EncryptedAuthStore(linkingFile, opts.keyHex);
    const auth = authStateFrom(store);
    let sock: WASocket | null = null;
    let aborted = false;
    let pairingRequested = false;
    let finished = false;
    let settle: (c: LinkedDevice | null) => void = () => {};
    let fail: (e: Error) => void = () => {};
    const done = new Promise<LinkedDevice | null>((resolve, reject) => {
      settle = resolve;
      fail = reject;
    });
    const blog = this.o.log.child({ part: "baileys-link" });
    blog.level = this.o.baileysLogLevel ?? "warn";

    // Xong: đóng socket liên kết (WhatsApp vừa đòi khởi động lại, lịch sử CHƯA gửi), chuyển khóa sang authFile
    const finish = async () => {
      if (finished) return;
      finished = true;
      const me = auth.state.creds.me?.id;
      // Baileys còn ghi vài khóa ngay sau khi nối (phiên LID của chính mình): đợi xong rồi mới đóng file, kẻo ghi vào file
      // đã đóng (ERR_INVALID_STATE). Thiếu khóa đó thì lần nối sau tự tạo lại, nên chỉ cần chờ ngắn
      await new Promise((r) => setTimeout(r, LINK_SETTLE_MS));
      if (aborted) return;
      sock?.end(undefined);
      store.close();
      if (!me) throw new Error(sessionT().t("linkedUnknownNumber"));
      removeAuthFile(opts.authFile);
      for (const suffix of ["", "-wal", "-shm"]) if (fs.existsSync(linkingFile + suffix)) fs.renameSync(linkingFile + suffix, opts.authFile + suffix);
      opts.onEvent({ type: "linked" });
      settle({ selfJid: `${jidUser(me)}@s.whatsapp.net` });
    };

    const start = () => {
      if (aborted) return;
      sock = makeWASocket({
        auth: { creds: auth.state.creds, keys: makeCacheableSignalKeyStore(auth.state.keys, blog as unknown as BaileysLogger) },
        logger: blog as unknown as BaileysLogger,
        browser: Browsers.macOS("Desktop"),
        syncFullHistory: true,
        markOnlineOnConnect: false,
      });
      sock.ev.on("creds.update", () => auth.saveCreds());
      sock.ev.on("connection.update", (u) => {
        if (aborted || finished) return;
        if (u.qr) {
          if (opts.phone && !pairingRequested && !auth.state.creds.registered) {
            pairingRequested = true;
            const digits = opts.phone.replace(/\D/g, "");
            void sock!
              .requestPairingCode(digits)
              .then((code) => opts.onEvent({ type: "pairing_code", code }))
              .catch((err: unknown) => fail(err instanceof Error ? err : new Error(String(err))));
          } else if (!opts.phone) {
            const qr = qrcode(0, "L");
            qr.addData(u.qr);
            qr.make();
            opts.onEvent({ type: "qr", qr: u.qr, imageBase64: qr.createDataURL(6, 8).replace(/^data:image\/gif;base64,/, "") });
          }
        }
        if (u.connection === "open") void finish().catch(fail);
        if (u.connection === "close") {
          const code = closeCodeOf(u.lastDisconnect);
          if (code === DisconnectReason.restartRequired && auth.state.creds.registered) void finish().catch(fail);
          else if (code === DisconnectReason.restartRequired) start();
          else if (!aborted) {
            store.close();
            removeAuthFile(linkingFile);
            fail(new Error(code === 408 ? sessionT().t("linkCodeExpired") : sessionT().t("linkFailedCode", { code: code ?? "?", detail: closeMessageOf(u.lastDisconnect) ?? "" })));
          }
        }
      });
    };
    start();
    return {
      done,
      abort: () => {
        aborted = true;
        sock?.end(undefined);
        try {
          store.close();
        } catch {
          /* đã đóng */
        }
        removeAuthFile(linkingFile);
        settle(null);
      },
    };
  }
}

/**
 * Socket Baileys THÔ từ file khóa đã mã hóa - chỉ cho bộ test L5 (số B đóng vai người nhắn qua lại với kho): cần những
 * thứ phiên của kho không mở ra (biên nhận đã đọc, tạo nhóm). Trả khi đã nối; `close` đóng socket và file khóa.
 */
export async function openRawBaileysSocket(o: { authFile: string; keyHex: string; log: Logger; logLevel?: string }): Promise<{ sock: WASocket; selfJid: string; close: () => void }> {
  const store = new EncryptedAuthStore(o.authFile, o.keyHex);
  if (!store.hasCreds()) {
    store.close();
    throw new WhatsAppLoggedOutError("Số B chưa liên kết");
  }
  const auth = authStateFrom(store);
  const blog = o.log.child({ part: "baileys-raw" });
  blog.level = o.logLevel ?? "warn";
  const sock = makeWASocket({
    auth: { creds: auth.state.creds, keys: makeCacheableSignalKeyStore(auth.state.keys, blog as unknown as BaileysLogger) },
    logger: blog as unknown as BaileysLogger,
    browser: Browsers.macOS("Desktop"),
    syncFullHistory: false,
    markOnlineOnConnect: false,
  });
  sock.ev.on("creds.update", () => auth.saveCreds());
  await new Promise<void>((resolve, reject) => {
    sock.ev.on("connection.update", (u) => {
      if (u.connection === "open") resolve();
      if (u.connection === "close") reject(new Error(`Số B không nối được (${closeCodeOf(u.lastDisconnect) ?? "?"})`));
    });
  });
  const close = () => {
    sock.end(undefined);
    store.close();
  };
  return { sock, selfJid: bareJid(auth.state.creds.me!.id), close };
}
