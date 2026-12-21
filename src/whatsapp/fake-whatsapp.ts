import crypto from "node:crypto";
import fs from "node:fs";
import { hasLinkedAuth, EncryptedAuthStore } from "./encrypted-auth-store.js";
import { bareJid, jidUser } from "./jid.js";
import {
  WhatsAppLoggedOutError,
  type LinkEvent,
  type MediaDownload,
  type SendMediaInput,
  type SendResult,
  type SendTextInput,
  type WaEvent,
  type WaGroupMetadata,
  type WaKey,
  type WhatsAppConnection,
  type WhatsAppConnector,
  type LinkedDevice,
} from "./whatsapp-port.js";
import { sessionT } from "../i18n/server-text.js";

/**
 * WhatsApp GIẢ trong bộ nhớ, điều khiển được từ test (tầng L2): cả daemon chạy trên nó không cần mạng hay số điện
 * thoại. Tạo tin tới (mọi loại), đợt lịch sử, sửa / xóa, cảm xúc, rớt mạng, bị hủy liên kết, "client outdated 405",
 * lỗi gửi. Ghi lại mọi lệnh gửi để test kiểm.
 *
 * Tin tạo ra có ĐÚNG hình dạng JSON của Baileys (key, messageTimestamp, message.*), nên đi qua đúng bộ chuẩn hóa thật.
 */
export type FakeSent =
  | { op: "text"; input: SendTextInput; msgId: string }
  | { op: "media"; input: SendMediaInput; msgId: string }
  | { op: "forward"; jid: string; message: unknown; msgId: string }
  | { op: "react"; key: WaKey; emoji: string }
  | { op: "delete"; key: WaKey }
  | { op: "read"; keys: WaKey[] }
  | { op: "presence"; jid: string; presence: string }
  | { op: "onWhatsApp"; phones: string[] };

export class FakeWhatsApp implements WhatsAppConnection {
  readonly selfJid: string;
  readonly selfLid: string | null;
  readonly selfName: string | null;
  readonly sent: FakeSent[] = [];
  /** Nội dung file theo msgId (downloadMedia trả cái này); không có = file đã hết hạn */
  readonly media = new Map<string, { bytes: Uint8Array; mime: string }>();
  readonly groups = new Map<string, WaGroupMetadata>();
  readonly lidToPn = new Map<string, string>();
  readReceipts: boolean | null = true;
  /** Mã số WhatsApp có đăng ký (onWhatsApp) */
  readonly registeredPhones = new Set<string>();

  private handlers = new Set<(e: WaEvent) => void>();
  private open = true;
  private closed: { code: number | null; reason: string | null } = { code: null, reason: null };
  private failNext: Error | null = null;
  private seq = 0;
  private clock = Date.parse("2026-12-19T03:00:00.000Z");

  constructor(opts: { selfJid?: string; selfLid?: string | null; selfName?: string | null } = {}) {
    this.selfJid = opts.selfJid ?? "84900000001@s.whatsapp.net";
    this.selfLid = opts.selfLid ?? null;
    this.selfName = opts.selfName ?? "Tôi";
  }

  // ---- điều khiển từ test ----

  private early: WaEvent[] = [];

  /** Như phiên thật: chưa ai nghe thì giữ lại, giao cho người nghe đầu tiên */
  emit(e: WaEvent): void {
    if (this.handlers.size === 0) return void this.early.push(e);
    for (const h of [...this.handlers]) h(e);
  }

  /** Giờ của tin tạo ra tiếp theo (giây); mỗi tin +1 giây */
  nextTimestamp(): number {
    this.clock += 1000;
    return Math.floor(this.clock / 1000);
  }

  newId(): string {
    return `FAKE${(++this.seq).toString(16).toUpperCase().padStart(12, "0")}`;
  }

  /** Dựng WAMessage tới */
  buildIncoming(o: { from: string; group?: string; message: Record<string, unknown>; pushName?: string; id?: string; fromMe?: boolean; timestamp?: number }): Record<string, unknown> {
    const key = o.group
      ? { remoteJid: o.group, fromMe: o.fromMe ?? false, id: o.id ?? this.newId(), participant: o.fromMe ? undefined : o.from }
      : { remoteJid: o.fromMe ? o.from : o.from, fromMe: o.fromMe ?? false, id: o.id ?? this.newId() };
    return { key, messageTimestamp: o.timestamp ?? this.nextTimestamp(), pushName: o.pushName ?? null, message: o.message };
  }

  /** Người khác gửi tin chữ tới (1-1 hoặc trong nhóm); trả WAMessage đã đẩy */
  receiveText(o: { from: string; text: string; group?: string; pushName?: string; mentions?: string[]; quoted?: { id: string; participant: string; text: string } }): Record<string, unknown> {
    const contextInfo = o.mentions || o.quoted ? { mentionedJid: o.mentions, stanzaId: o.quoted?.id, participant: o.quoted?.participant, quotedMessage: o.quoted ? { conversation: o.quoted.text } : undefined } : undefined;
    const message = contextInfo ? { extendedTextMessage: { text: o.text, contextInfo } } : { conversation: o.text };
    const m = this.buildIncoming({ from: o.from, group: o.group, pushName: o.pushName, message });
    this.emit({ type: "messages", messages: [m], upsertType: "notify" });
    return m;
  }

  /** Người khác gửi file; nội dung giữ để downloadMedia trả về */
  receiveMedia(o: { from: string; group?: string; kind: "image" | "video" | "audio" | "document" | "sticker"; bytes: Uint8Array; mime: string; fileName?: string; caption?: string; ptt?: boolean }): Record<string, unknown> {
    const body: Record<string, unknown> = { mimetype: o.mime, fileLength: o.bytes.byteLength, directPath: `/v/t62/fake-${this.seq + 1}`, mediaKey: Buffer.from(crypto.randomBytes(32)).toString("base64") };
    if (o.caption) body.caption = o.caption;
    if (o.fileName) body.fileName = o.fileName;
    if (o.kind === "audio") body.ptt = o.ptt ?? true;
    const m = this.buildIncoming({ from: o.from, group: o.group, message: { [`${o.kind}Message`]: body } });
    this.media.set(String((m.key as WaKey).id), { bytes: o.bytes, mime: o.mime });
    this.emit({ type: "messages", messages: [m], upsertType: "notify" });
    return m;
  }

  receiveReaction(o: { from: string; target: WaKey; emoji: string; group?: string }): void {
    const m = this.buildIncoming({ from: o.from, group: o.group, message: { reactionMessage: { key: o.target, text: o.emoji, senderTimestampMs: this.clock } } });
    this.emit({ type: "messages", messages: [m], upsertType: "notify" });
  }

  receiveEdit(o: { from: string; target: WaKey; text: string; group?: string }): void {
    const m = this.buildIncoming({ from: o.from, group: o.group, message: { protocolMessage: { key: o.target, type: 14, editedMessage: { conversation: o.text }, timestampMs: this.clock } } });
    this.emit({ type: "messages", messages: [m], upsertType: "notify" });
  }

  receiveRevoke(o: { from: string; target: WaKey; group?: string }): void {
    const m = this.buildIncoming({ from: o.from, group: o.group, message: { protocolMessage: { key: o.target, type: 0 } } });
    this.emit({ type: "messages", messages: [m], upsertType: "notify" });
  }

  /** Đợt lịch sử như lúc vừa liên kết */
  sendHistory(
    messages: unknown[],
    o: { contacts?: Array<{ id: string; name?: string; notify?: string }>; chats?: Array<{ id: string; name?: string }>; isLatest?: boolean; lidPnMappings?: Array<{ lid: string; pn: string }> } = {},
  ): void {
    this.emit({ type: "history", messages, contacts: o.contacts ?? [], chats: o.chats ?? [], lidPnMappings: o.lidPnMappings ?? [], isLatest: o.isLatest ?? true, progress: o.isLatest === false ? 50 : 100, syncType: 2 });
  }

  /** Rớt kết nối (WhatsApp đóng socket); `loggedOut` = bị hủy liên kết (401) */
  disconnect(o: { code?: number; reason?: string; loggedOut?: boolean } = {}): void {
    this.open = false;
    this.closed = { code: o.code ?? 428, reason: o.reason ?? "Connection Closed" };
    this.emit({ type: "connection", state: "closed", closeCode: this.closed.code, closeReason: this.closed.reason, loggedOut: o.loggedOut ?? false });
  }

  reconnect(): void {
    this.open = true;
    this.closed = { code: null, reason: null };
    this.emit({ type: "connection", state: "open" });
  }

  /** Lần gửi kế tiếp lỗi (vd giả "rate-overlimit" hay "not-authorized") */
  failNextSend(err: Error): void {
    this.failNext = err;
  }

  // ---- WhatsAppConnection ----

  onEvent(handler: (e: WaEvent) => void): () => void {
    this.handlers.add(handler);
    for (const e of this.early.splice(0)) this.emit(e);
    return () => this.handlers.delete(handler);
  }

  isOpen(): boolean {
    return this.open;
  }

  retryInfo() {
    return { retryAt: this.open ? null : new Date(this.clock + 5000).toISOString(), closeCode: this.closed.code, closeReason: this.closed.reason };
  }

  reconnectNow(): boolean {
    if (this.open) return false;
    this.reconnect();
    return true;
  }

  private guard(): void {
    if (!this.open) throw new Error(sessionT().t("notConnected"));
    if (this.failNext) {
      const err = this.failNext;
      this.failNext = null;
      throw err;
    }
  }

  /** Tin mình vừa gửi, như Baileys đẩy lại (messages.upsert type append) */
  private echo(jid: string, message: Record<string, unknown>): SendResult {
    const id = this.newId();
    const m = { key: { remoteJid: jid, fromMe: true, id }, messageTimestamp: this.nextTimestamp(), message };
    this.emit({ type: "messages", messages: [m], upsertType: "append" });
    return { msgId: id, message: m };
  }

  async sendText(input: SendTextInput): Promise<SendResult> {
    this.guard();
    const contextInfo = input.mentions?.length || input.quoted ? { mentionedJid: input.mentions, ...(input.quoted ? { stanzaId: (input.quoted as { key: WaKey }).key.id, participant: (input.quoted as { key: WaKey }).key.participant ?? (input.quoted as { key: WaKey }).key.remoteJid } : {}) } : undefined;
    const r = this.echo(input.jid, contextInfo ? { extendedTextMessage: { text: input.text, contextInfo } } : { conversation: input.text });
    this.sent.push({ op: "text", input, msgId: r.msgId! });
    return r;
  }

  async sendMedia(input: SendMediaInput): Promise<SendResult> {
    this.guard();
    const bytes = fs.readFileSync(input.filePath);
    const r = this.echo(input.jid, { [`${input.kind}Message`]: { mimetype: input.mime, caption: input.caption, fileName: input.fileName, fileLength: bytes.byteLength, directPath: `/v/t62/sent-${this.seq}` } });
    this.media.set(r.msgId!, { bytes, mime: input.mime });
    this.sent.push({ op: "media", input, msgId: r.msgId! });
    return r;
  }

  async forward(jid: string, message: unknown): Promise<SendResult> {
    this.guard();
    const inner = ((message as { message?: Record<string, unknown> }).message ?? {}) as Record<string, unknown>;
    const r = this.echo(jid, inner.conversation !== undefined ? { extendedTextMessage: { text: inner.conversation, contextInfo: { isForwarded: true } } } : inner);
    this.sent.push({ op: "forward", jid, message, msgId: r.msgId! });
    return r;
  }

  async react(key: WaKey, emoji: string): Promise<void> {
    this.guard();
    this.sent.push({ op: "react", key, emoji });
    this.echo(key.remoteJid, { reactionMessage: { key, text: emoji, senderTimestampMs: this.clock } });
  }

  async deleteForEveryone(key: WaKey): Promise<void> {
    this.guard();
    this.sent.push({ op: "delete", key });
    this.echo(key.remoteJid, { protocolMessage: { key, type: 0 } });
  }

  async readMessages(keys: WaKey[]): Promise<void> {
    this.guard();
    this.sent.push({ op: "read", keys });
  }

  async sendPresence(jid: string, presence: "composing" | "paused"): Promise<void> {
    if (!this.open) throw new Error(sessionT().t("notConnected"));
    this.sent.push({ op: "presence", jid, presence });
  }

  async downloadMedia(message: unknown): Promise<MediaDownload> {
    if (!this.open) throw new Error(sessionT().t("notConnected"));
    const id = String((message as { key?: WaKey }).key?.id);
    const file = this.media.get(id);
    if (!file) {
      const err = new Error("Media expired (410)") as Error & { status?: number };
      err.status = 410;
      throw err;
    }
    return {
      stream: (async function* () {
        yield file.bytes;
      })(),
      mime: file.mime,
    };
  }

  async groupMetadata(jid: string): Promise<WaGroupMetadata> {
    const g = this.groups.get(bareJid(jid));
    if (!g) throw new Error("item-not-found");
    return g;
  }

  async profilePictureUrl(): Promise<string | null> {
    return null;
  }

  async onWhatsApp(phones: string[]) {
    this.sent.push({ op: "onWhatsApp", phones });
    return phones.map((phone) => {
      const digits = phone.replace(/\D/g, "");
      const exists = this.registeredPhones.has(digits);
      return { phone, jid: exists ? `${digits}@s.whatsapp.net` : null, exists };
    });
  }

  async readReceiptsEnabled(): Promise<boolean | null> {
    return this.readReceipts;
  }

  async pnForLid(lid: string): Promise<string | null> {
    return this.lidToPn.get(bareJid(lid)) ?? null;
  }

  close(): void {
    this.open = false;
  }

  async logout(): Promise<void> {
    this.open = false;
  }

  /** Mã ngắn của mình (phần số) - tiện cho test */
  get selfUser(): string {
    return jidUser(this.selfJid);
  }
}

/**
 * Bộ mở phiên GIẢ: `connect` trả phiên giả khi file khóa có creds (đã "liên kết"); `link` phát mã QR / mã ghép rồi chờ
 * test gọi `completeLink()` (hoặc tự xong ngay khi `autoLink`). Liên kết xong thì ghi creds giả (mã hóa) vào file khóa.
 */
export class FakeWhatsAppConnector implements WhatsAppConnector {
  readonly connections: FakeWhatsApp[] = [];
  connectError: Error | null = null;
  /** Số mà lượt liên kết TIẾP THEO trả về (mặc định selfJid của bộ mở phiên) - để test liên kết nhiều số */
  nextLinkJid: string | null = null;
  /** Chạy ngay khi phiên giả vừa mở, TRƯỚC khi ai kịp nghe (như lịch sử / tin offline tới ngay sau khi nối) */
  onConnected: ((conn: FakeWhatsApp) => void) | null = null;
  private pendingLink: (() => void) | null = null;

  constructor(private readonly opts: { selfJid?: string; selfName?: string; autoLink?: boolean } = {}) {}

  get current(): FakeWhatsApp | undefined {
    return this.connections.at(-1);
  }

  async connect(o: { authFile: string; keyHex: string; getMessage?: (key: WaKey) => unknown | undefined }): Promise<WhatsAppConnection> {
    if (this.connectError) throw this.connectError;
    if (!hasLinkedAuth(o.authFile, o.keyHex)) throw new WhatsAppLoggedOutError();
    // Như Baileys: phiên mở ra là số đã lưu trong khóa
    const store = new EncryptedAuthStore(o.authFile, o.keyHex);
    const me = (JSON.parse(store.get("creds", "creds") ?? "{}") as { me?: { id?: string } }).me?.id;
    store.close();
    const conn = new FakeWhatsApp({ selfJid: me ?? this.opts.selfJid, selfName: this.opts.selfName });
    this.connections.push(conn);
    this.onConnected?.(conn);
    return conn;
  }

  link(o: { authFile: string; keyHex: string; phone?: string; onEvent: (e: LinkEvent) => void }) {
    let settle: (c: LinkedDevice | null) => void = () => {};
    const done = new Promise<LinkedDevice | null>((resolve) => (settle = resolve));
    queueMicrotask(() => {
      if (o.phone) o.onEvent({ type: "pairing_code", code: "FAKE1234" });
      else o.onEvent({ type: "qr", qr: "2@fake-qr", imageBase64: Buffer.from("fake-qr-png").toString("base64") });
      const jid = this.nextLinkJid ?? this.opts.selfJid ?? "84900000001@s.whatsapp.net";
      this.nextLinkJid = null;
      this.pendingLink = () => {
        const store = new EncryptedAuthStore(o.authFile, o.keyHex);
        store.setMany([{ type: "creds", id: "creds", value: JSON.stringify({ me: { id: jid } }) }]);
        store.close();
        o.onEvent({ type: "linked" });
        settle({ selfJid: jid });
      };
      if (this.opts.autoLink) this.completeLink();
    });
    return { done, abort: () => settle(null) };
  }

  /** Điện thoại "quét QR" / "nhập mã ghép" xong */
  completeLink(): void {
    const f = this.pendingLink;
    this.pendingLink = null;
    f?.();
  }
}
