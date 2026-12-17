'use strict';

const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const QRCode = require('qrcode');
const pino = require('pino');
const makeWASocket = require('@whiskeysockets/baileys').default;
const {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  downloadMediaMessage,
  Browsers,
} = require('@whiskeysockets/baileys');
const {
  normalizeJid,
  isGroupJid,
  parseMessageContent,
  extensionFor,
  safeFileName,
  toTimestampSeconds,
  displayNameFor,
} = require('./utils');

const STATUS_NAMES = {
  0: 'error',
  1: 'pending',
  2: 'sent',
  3: 'delivered',
  4: 'read',
  5: 'played',
};

const PREVIEW_LABELS = {
  image: 'Photo',
  video: 'Video',
  audio: 'Audio',
  document: 'Document',
  sticker: 'Sticker',
  location: 'Location',
  contact: 'Contact',
};

class WhatsAppClient extends EventEmitter {
  constructor(config, store) {
    super();
    this.config = config;
    this.store = store;
    this.sock = null;
    this.state = 'starting'; // starting | qr | connecting | open | closed | logged-out
    this.qrDataUrl = null;
    this.me = null;
    this.lastError = '';
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.starting = false;
    this.stopped = false;
    this.rawCache = new Map(); // message id -> raw Baileys message (for media retry)
    this.avatarCache = new Map(); // jid -> {url, at}
    this.groupNameRequests = new Set();
    this.autoReply = this.loadAutoReply();
    this.lastAutoReplyAt = new Map();
    this.scheduled = this.loadScheduled();
    this.scheduledTimer = setInterval(() => this.runScheduled(), 15000);
    if (this.scheduledTimer.unref) this.scheduledTimer.unref();
  }

  // ---------- automation settings (off by default) ----------
  loadAutoReply() {
    try {
      const data = JSON.parse(fs.readFileSync(this.config.autoReplyFile, 'utf8'));
      return {
        enabled: Boolean(data.enabled),
        message: String(data.message || '').slice(0, 1000),
        cooldownMinutes: Math.min(1440, Math.max(5, Number(data.cooldownMinutes) || 60)),
        rules: Array.isArray(data.rules) ? data.rules.slice(0, 50) : [],
      };
    } catch {
      return { enabled: false, message: '', cooldownMinutes: 60, rules: [] };
    }
  }

  setAutoReply(settings) {
    this.autoReply = {
      enabled: Boolean(settings.enabled),
      message: String(settings.message || '').slice(0, 1000),
      cooldownMinutes: Math.min(
        1440,
        Math.max(5, Number(settings.cooldownMinutes) || 60)
      ),
      rules: Array.isArray(settings.rules)
        ? settings.rules
            .filter((r) => r && r.keyword && r.response)
            .slice(0, 50)
            .map((r) => ({
              keyword: String(r.keyword).slice(0, 100),
              response: String(r.response).slice(0, 1000),
            }))
        : this.autoReply.rules || [],
    };
    fs.mkdirSync(path.dirname(this.config.autoReplyFile), { recursive: true });
    fs.writeFileSync(this.config.autoReplyFile, JSON.stringify(this.autoReply, null, 2));
    return this.autoReply;
  }

  loadScheduled() {
    try {
      const data = JSON.parse(fs.readFileSync(this.config.scheduledFile, 'utf8'));
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  saveScheduled() {
    fs.mkdirSync(path.dirname(this.config.scheduledFile), { recursive: true });
    fs.writeFileSync(this.config.scheduledFile, JSON.stringify(this.scheduled, null, 2));
    this.emit('scheduled', this.scheduled);
  }

  addScheduled(jid, text, sendAt) {
    const clean = String(text || '').trim();
    if (!clean) throw new Error('Message is empty.');
    const when = Number(sendAt);
    if (!Number.isFinite(when) || when < Date.now() - 60000) {
      throw new Error('Choose a future date and time.');
    }
    const item = {
      id: 'sch-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      jid: normalizeJid(jid),
      text: clean.slice(0, 4000),
      sendAt: when,
      status: 'pending',
      createdAt: Date.now(),
    };
    this.scheduled.push(item);
    this.saveScheduled();
    return item;
  }

  cancelScheduled(id) {
    const before = this.scheduled.length;
    this.scheduled = this.scheduled.filter((i) => i.id !== id || i.status !== 'pending');
    if (this.scheduled.length !== before) this.saveScheduled();
    return this.scheduled;
  }

  async runScheduled() {
    if (this.state !== 'open') return;
    const due = this.scheduled.filter((i) => i.status === 'pending' && i.sendAt <= Date.now());
    for (const item of due) {
      item.status = 'sending';
      try {
        await this.sendText(item.jid, item.text);
        item.status = 'sent';
        item.sentAt = Date.now();
      } catch (err) {
        item.status = 'failed';
        item.error = err.message;
      }
      this.saveScheduled();
    }
  }

  status() {
    return {
      state: this.state,
      me: this.me,
      hasQr: Boolean(this.qrDataUrl),
      lastError: this.lastError,
    };
  }

  setState(state, lastError) {
    this.state = state;
    if (lastError !== undefined) this.lastError = lastError;
    this.emit('status', this.status());
  }

  // ---------- connection lifecycle ----------
  async start() {
    if (this.starting || this.stopped) return;
    this.starting = true;
    try {
      fs.mkdirSync(this.config.authDir, { recursive: true });
      fs.mkdirSync(this.config.mediaDir, { recursive: true });
      const { state, saveCreds } = await useMultiFileAuthState(this.config.authDir);

      let version;
      try {
        ({ version } = await fetchLatestBaileysVersion());
      } catch {
        version = undefined; // Baileys falls back to its bundled version.
      }

      const sock = makeWASocket({
        auth: state,
        version,
        logger: pino({ level: 'silent' }),
        browser: Browsers.ubuntu('Chrome'),
        syncFullHistory: true,
        markOnlineOnConnect: false,
        generateHighQualityLinkPreview: false,
        getMessage: async (key) => {
          const raw = this.rawCache.get(key.id);
          return raw ? raw.message : undefined;
        },
      });
      this.sock = sock;
      this.registered = Boolean(state.creds.registered);

      sock.ev.on('creds.update', saveCreds);
      sock.ev.on('connection.update', (update) => {
        this.onConnectionUpdate(update).catch((err) =>
          console.error('[whatsapp] connection.update error:', err.message)
        );
      });
      sock.ev.on('messaging-history.set', ({ chats, contacts, messages }) => {
        for (const contact of contacts || []) this.store.upsertContact(contact);
        for (const chat of chats || []) this.store.upsertChat(chat);
        for (const raw of messages || []) this.ingest(raw, { history: true });
        this.emitChats();
      });
      sock.ev.on('chats.upsert', (chats) => {
        for (const chat of chats) this.store.upsertChat(chat);
        this.emitChats();
      });
      sock.ev.on('chats.update', (updates) => {
        for (const update of updates) this.store.upsertChat(update);
        this.emitChats();
      });
      sock.ev.on('contacts.upsert', (contacts) => {
        for (const contact of contacts) this.store.upsertContact(contact);
        this.emitChats();
      });
      sock.ev.on('contacts.update', (updates) => {
        for (const update of updates) this.store.upsertContact(update);
        this.emitChats();
      });
      sock.ev.on('messages.upsert', ({ messages, type }) => {
        for (const raw of messages) {
          this.ingest(raw, { live: type === 'notify' });
        }
      });
      sock.ev.on('messages.update', (updates) => {
        for (const { key, update } of updates) {
          if (update.status === undefined || !key.remoteJid) continue;
          const status = STATUS_NAMES[update.status] || 'sent';
          const msg = this.store.updateMessageStatus(key.remoteJid, key.id, status);
          if (msg) this.emit('message-status', { jid: msg.jid, id: msg.id, status });
        }
      });
      sock.ev.on('presence.update', ({ id, presences }) => {
        const first = Object.values(presences || {})[0];
        if (first) {
          this.emit('presence', { jid: normalizeJid(id), presence: first.lastKnownPresence });
        }
      });
    } catch (err) {
      console.error('[whatsapp] start failed:', err.message);
      this.setState('closed', err.message);
      this.scheduleReconnect();
    } finally {
      this.starting = false;
    }
  }

  async onConnectionUpdate(update) {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      // Real QR string from WhatsApp, rendered locally as an image.
      this.qrDataUrl = await QRCode.toDataURL(qr, { width: 360, margin: 2 });
      this.setState('qr', '');
      this.emit('qr', this.qrDataUrl);
    }

    if (connection === 'connecting' && this.state !== 'qr') {
      this.setState('connecting');
    }

    if (connection === 'open') {
      this.qrDataUrl = null;
      this.reconnectAttempts = 0;
      const user = this.sock?.user || {};
      this.me = {
        id: normalizeJid(user.id || ''),
        name: user.name || user.notify || '',
      };
      this.setState('open', '');
      console.log('[whatsapp] connected as', this.me.id);
      this.emitChats();
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const reason = lastDisconnect?.error?.message || 'connection closed';
      this.qrDataUrl = null;
      console.log('[whatsapp] closed:', statusCode, reason);

      if (statusCode === DisconnectReason.loggedOut) {
        // Session was unlinked from the phone: wipe it and offer a fresh QR.
        this.me = null;
        this.clearAuthFiles();
        this.setState('logged-out', 'Session was unlinked. Scan the new QR code to reconnect.');
        this.scheduleReconnect(2000);
      } else if (statusCode === DisconnectReason.connectionReplaced) {
        this.setState('closed', 'Another session replaced this connection. Press Reconnect to take over again.');
      } else if (statusCode === DisconnectReason.forbidden) {
        this.setState('closed', 'WhatsApp refused this connection (403). Wait a while before reconnecting.');
      } else if (!this.stopped) {
        const friendly = /websocket|eproto|enotfound|econnreset|etimedout|network/i.test(reason)
          ? 'Could not reach WhatsApp servers. Check the internet connection — retrying automatically.'
          : reason.slice(0, 200);
        this.setState('closed', friendly);
        this.scheduleReconnect();
      }
    }
  }

  scheduleReconnect(delayMs) {
    if (this.stopped || this.reconnectTimer) return;
    const delay =
      delayMs ?? Math.min(60000, 3000 * 2 ** Math.min(this.reconnectAttempts, 4));
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.start();
    }, delay);
    if (this.reconnectTimer.unref) this.reconnectTimer.unref();
  }

  clearAuthFiles() {
    try {
      fs.rmSync(this.config.authDir, { recursive: true, force: true });
    } catch (err) {
      console.error('[whatsapp] could not clear auth files:', err.message);
    }
  }

  async reconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.reconnectAttempts = 0;
    try {
      this.sock?.end(undefined);
    } catch {
      /* already closed */
    }
    this.sock = null;
    this.setState('connecting', '');
    await this.start();
  }

  async logout() {
    try {
      await this.sock?.logout();
    } catch {
      /* offline or already logged out: local wipe below still applies */
    }
    try {
      this.sock?.end(undefined);
    } catch {
      /* ignore */
    }
    this.sock = null;
    this.me = null;
    this.qrDataUrl = null;
    this.clearAuthFiles();
    this.store.clearAll();
    this.setState('logged-out', '');
    this.emitChats();
    this.scheduleReconnect(1500);
  }

  async requestPairingCode(phone) {
    if (this.state === 'open') throw new Error('Already connected.');
    if (!this.sock) throw new Error('Connection is still starting. Try again in a few seconds.');
    const digits = String(phone || '').replace(/[^0-9]/g, '');
    if (digits.length < 7 || digits.length > 15) {
      throw new Error('Enter your full WhatsApp number with country code, digits only.');
    }
    const code = await this.sock.requestPairingCode(digits);
    return code.replace(/(.{4})(?=.)/g, '$1-');
  }

  // ---------- incoming messages ----------
  ingest(raw, { history = false, live = false } = {}) {
    if (!raw?.key?.remoteJid || !raw.message) return null;
    const remoteJid = normalizeJid(raw.key.remoteJidAlt || raw.key.remoteJid);
    if (remoteJid === 'status@broadcast') return null;

    const parsed = parseMessageContent(raw.message);
    if (!parsed) return null;
    if (parsed.type === 'reaction') {
      const sender = raw.key.fromMe
        ? this.me?.id || 'me'
        : normalizeJid(raw.key.participantAlt || raw.key.participant || remoteJid);
      const target = this.store.addReaction(remoteJid, parsed.targetId, sender, parsed.text);
      if (target && !history) this.emit('message', target);
      return null;
    }

    const fromMe = Boolean(raw.key.fromMe);
    const participant = raw.key.participantAlt || raw.key.participant;
    const senderJid = fromMe
      ? this.me?.id || ''
      : normalizeJid(participant || remoteJid);
    const senderName = fromMe
      ? 'You'
      : raw.pushName ||
        displayNameFor(senderJid, this.store.contacts.get(senderJid));

    if (raw.pushName && !fromMe && senderJid) {
      this.store.upsertContact({ id: senderJid, notify: raw.pushName });
    }

    const preview =
      parsed.text ||
      PREVIEW_LABELS[parsed.type] ||
      `[${parsed.type}]`;

    const message = {
      id: raw.key.id,
      jid: remoteJid,
      fromMe,
      senderJid,
      senderName,
      type: parsed.type,
      text: parsed.text || '',
      preview: isGroupJid(remoteJid) && !fromMe ? `${senderName}: ${preview}` : preview,
      timestamp: toTimestampSeconds(raw.messageTimestamp),
      status: STATUS_NAMES[raw.status] || (fromMe ? 'sent' : 'read'),
      mimetype: parsed.mimetype || '',
      fileName: parsed.fileName || '',
      fileLength: parsed.fileLength || 0,
      seconds: parsed.seconds || 0,
      ptt: Boolean(parsed.ptt),
      mediaUrl: null,
      quoted: parsed.quoted || null,
      reactions: [],
      starred: false,
      deleted: false,
      key: {
        remoteJid: raw.key.remoteJid,
        id: raw.key.id,
        fromMe,
        participant: raw.key.participant,
      },
    };

    const isNew = !this.store.messagesFor(remoteJid).some((m) => m.id === message.id);
    this.store.addMessage(message);
    this.rememberRaw(raw);

    const chat = this.store.ensureChat(remoteJid);
    if (live && !fromMe && isNew) {
      chat.unread = (chat.unread || 0) + 1;
      this.store.saveSoon();
    }
    if (isGroupJid(remoteJid) && chat.name === 'Group') {
      this.fetchGroupName(remoteJid);
    }

    if (!history) {
      this.emit('message', message);
      this.emitChats();
      if (live && !fromMe && isNew) this.maybeAutoReply(message);
    }

    const isMedia = ['image', 'video', 'audio', 'document', 'sticker'].includes(parsed.type);
    if (isMedia && !history) {
      this.downloadMedia(raw, message).catch((err) =>
        console.error('[whatsapp] media download failed:', err.message)
      );
    }
    return message;
  }

  rememberRaw(raw) {
    this.rawCache.set(raw.key.id, raw);
    if (this.rawCache.size > 500) {
      const oldest = this.rawCache.keys().next().value;
      this.rawCache.delete(oldest);
    }
  }

  async fetchGroupName(jid) {
    if (this.groupNameRequests.has(jid) || !this.sock) return;
    this.groupNameRequests.add(jid);
    try {
      const meta = await this.sock.groupMetadata(jid);
      if (meta?.subject) {
        this.store.upsertChat({ id: jid, name: meta.subject });
        this.emitChats();
      }
    } catch {
      /* group metadata is best-effort */
    } finally {
      this.groupNameRequests.delete(jid);
    }
  }

  async downloadMedia(raw, message) {
    if (message.fileLength > this.config.maxDownloadBytes) {
      message.mediaError = 'File too large to auto-download on this device.';
      this.store.addMessage(message);
      this.emit('message', message);
      return message;
    }
    const buffer = await downloadMediaMessage(
      raw,
      'buffer',
      {},
      { logger: pino({ level: 'silent' }), reuploadRequest: this.sock.updateMediaMessage }
    );
    const ext = extensionFor(message.mimetype, message.fileName);
    const fileName = `${safeFileName(message.id)}${ext}`;
    fs.mkdirSync(this.config.mediaDir, { recursive: true });
    fs.writeFileSync(path.join(this.config.mediaDir, fileName), buffer);
    message.mediaUrl = `/media/${fileName}`;
    this.store.addMessage(message);
    this.emit('message', message);
    return message;
  }

  async downloadStoredMedia(jid, id) {
    const message = this.store.messagesFor(jid).find((m) => m.id === id);
    if (!message) throw new Error('Message not found.');
    if (message.mediaUrl) return message;
    const raw = this.rawCache.get(id);
    if (!raw) {
      throw new Error('This media is no longer available to download in this session.');
    }
    return this.downloadMedia(raw, message);
  }

  maybeAutoReply(message) {
    if (isGroupJid(message.jid) || message.jid.endsWith('@broadcast')) return;
    const { enabled, message: replyText, cooldownMinutes, rules } = this.autoReply;
    const incoming = (message.text || '').trim().toLowerCase();
    let response = '';
    if (incoming && Array.isArray(rules)) {
      const rule = rules.find(
        (r) => r.keyword && incoming.includes(r.keyword.trim().toLowerCase())
      );
      if (rule) response = rule.response;
    }
    if (!response && enabled && replyText.trim()) response = replyText;
    if (!response) return;
    const last = this.lastAutoReplyAt.get(message.jid) || 0;
    if (Date.now() - last < cooldownMinutes * 60 * 1000) return;
    this.lastAutoReplyAt.set(message.jid, Date.now());
    setTimeout(() => {
      this.sendText(message.jid, response).catch((err) =>
        console.error('[automation] auto-reply failed:', err.message)
      );
    }, 2000);
  }

  // ---------- sending ----------
  ensureOpen() {
    if (this.state !== 'open' || !this.sock) {
      throw new Error('WhatsApp is not connected yet.');
    }
  }

  async sendText(jid, text, quotedId) {
    this.ensureOpen();
    const clean = String(text || '').trim();
    if (!clean) throw new Error('Message is empty.');
    const options = {};
    if (quotedId && this.rawCache.has(quotedId)) options.quoted = this.rawCache.get(quotedId);
    const sent = await this.sock.sendMessage(normalizeJid(jid), { text: clean }, options);
    return this.ingest(sent, {}) || { id: sent?.key?.id, jid, text: clean, fromMe: true };
  }

  async sendReaction(jid, id, emoji) {
    this.ensureOpen();
    const message = this.store.findMessage(jid, id);
    if (!message?.key) throw new Error('Message not found.');
    await this.sock.sendMessage(normalizeJid(jid), {
      reaction: { text: emoji || '', key: message.key },
    });
    const updated = this.store.addReaction(jid, id, this.me?.id || 'me', emoji || '');
    if (updated) this.emit('message', updated);
    return updated;
  }

  async deleteMessage(jid, id) {
    this.ensureOpen();
    const message = this.store.findMessage(jid, id);
    if (!message?.key) throw new Error('Message not found.');
    if (!message.fromMe) throw new Error('You can only delete your own messages for everyone.');
    await this.sock.sendMessage(normalizeJid(jid), { delete: message.key });
    const updated = this.store.markDeleted(jid, id);
    if (updated) this.emit('message', updated);
    return updated;
  }

  async contactInfo(jid) {
    const key = normalizeJid(jid);
    const chat = this.store.ensureChat(key);
    const info = {
      jid: key,
      name: chat.name,
      isGroup: isGroupJid(key),
      about: '',
      participants: 0,
      description: '',
    };
    if (this.state === 'open' && this.sock) {
      try {
        if (info.isGroup) {
          const meta = await this.sock.groupMetadata(key);
          info.name = meta.subject || info.name;
          info.participants = meta.participants?.length || 0;
          info.description = meta.desc || '';
        } else {
          const status = await this.sock.fetchStatus(key);
          info.about = status?.status || '';
        }
      } catch {
        /* contact details are best-effort */
      }
    }
    return info;
  }

  async sendMedia(jid, file, caption) {
    this.ensureOpen();
    const mime = file.mimetype || 'application/octet-stream';
    const stream = () => fs.createReadStream(file.path);
    let content;
    if (mime.startsWith('image/')) {
      content = { image: stream(), caption: caption || undefined, mimetype: mime };
    } else if (mime.startsWith('video/')) {
      content = { video: stream(), caption: caption || undefined, mimetype: mime };
    } else if (mime.startsWith('audio/')) {
      content = { audio: stream(), mimetype: mime, ptt: false };
    } else {
      content = {
        document: stream(),
        mimetype: mime,
        fileName: safeFileName(file.originalname),
        caption: caption || undefined,
      };
    }
    const sent = await this.sock.sendMessage(normalizeJid(jid), content);
    const message = this.ingest(sent, {});
    // Keep a local copy so the dashboard can preview what was just sent.
    if (message) {
      const ext = extensionFor(mime, file.originalname);
      const fileName = `${safeFileName(message.id)}${ext}`;
      fs.mkdirSync(this.config.mediaDir, { recursive: true });
      fs.copyFileSync(file.path, path.join(this.config.mediaDir, fileName));
      message.mediaUrl = `/media/${fileName}`;
      message.fileName = message.fileName || safeFileName(file.originalname);
      this.store.addMessage(message);
      this.emit('message', message);
    }
    return message;
  }

  async markRead(jid) {
    const chat = this.store.markRead(jid);
    this.emitChats();
    if (this.state === 'open' && this.sock) {
      const keys = this.store
        .messagesFor(jid)
        .filter((m) => !m.fromMe && m.key)
        .slice(-20)
        .map((m) => m.key);
      if (keys.length) {
        try {
          await this.sock.readMessages(keys);
        } catch {
          /* read receipts are best-effort */
        }
      }
    }
    return chat;
  }

  async checkNumber(jid) {
    this.ensureOpen();
    const results = await this.sock.onWhatsApp(normalizeJid(jid));
    const first = Array.isArray(results) ? results[0] : null;
    return { exists: Boolean(first?.exists), jid: first?.jid ? normalizeJid(first.jid) : jid };
  }

  async profilePicture(jid) {
    const key = normalizeJid(jid);
    const cached = this.avatarCache.get(key);
    if (cached && Date.now() - cached.at < 60 * 60 * 1000) return cached.url;
    if (this.state !== 'open' || !this.sock) return null;
    try {
      const url = await this.sock.profilePictureUrl(key, 'image');
      this.avatarCache.set(key, { url: url || null, at: Date.now() });
      return url || null;
    } catch {
      this.avatarCache.set(key, { url: null, at: Date.now() });
      return null;
    }
  }

  async subscribePresence(jid) {
    if (this.state !== 'open' || !this.sock) return;
    try {
      await this.sock.presenceSubscribe(normalizeJid(jid));
    } catch {
      /* presence is best-effort */
    }
  }

  async sendTyping(jid, typing) {
    if (this.state !== 'open' || !this.sock) return;
    try {
      await this.sock.sendPresenceUpdate(typing ? 'composing' : 'paused', normalizeJid(jid));
    } catch {
      /* presence is best-effort */
    }
  }

  emitChats() {
    this.emit('chats', this.store.chatList());
  }
}

module.exports = { WhatsAppClient };
