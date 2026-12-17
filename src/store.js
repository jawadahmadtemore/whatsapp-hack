'use strict';

const fs = require('fs');
const path = require('path');
const { normalizeJid, displayNameFor, isGroupJid } = require('./utils');

const MAX_MESSAGES_PER_CHAT = 300;

/**
 * Small JSON-backed store for contacts, chats and recent messages.
 * Everything stays on the phone in data/store.json (never uploaded).
 */
class Store {
  constructor(dataDir) {
    this.file = path.join(dataDir, 'store.json');
    this.contacts = new Map(); // jid -> {jid,name,notify,verifiedName}
    this.chats = new Map(); // jid -> {jid,name,unread,lastMessage,lastTime,pinned,archived}
    this.messages = new Map(); // jid -> [message,...] oldest first
    this._saveTimer = null;
    this.load();
  }

  load() {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      const data = JSON.parse(raw);
      for (const c of data.contacts || []) this.contacts.set(c.jid, c);
      for (const c of data.chats || []) this.chats.set(c.jid, c);
      for (const [jid, list] of Object.entries(data.messages || {})) {
        this.messages.set(jid, Array.isArray(list) ? list.slice(-MAX_MESSAGES_PER_CHAT) : []);
      }
    } catch {
      // First run or unreadable file: start empty, never crash the server.
    }
  }

  saveSoon() {
    if (this._saveTimer) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this.save();
    }, 1500);
    if (this._saveTimer.unref) this._saveTimer.unref();
  }

  save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const data = {
        contacts: [...this.contacts.values()],
        chats: [...this.chats.values()],
        messages: Object.fromEntries(this.messages),
      };
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data));
      fs.renameSync(tmp, this.file);
    } catch (err) {
      console.error('[store] could not save:', err.message);
    }
  }

  upsertContact(contact) {
    if (!contact?.id) return null;
    const jid = normalizeJid(contact.id);
    const prev = this.contacts.get(jid) || { jid };
    const next = {
      ...prev,
      jid,
      name: contact.name || prev.name || '',
      notify: contact.notify || prev.notify || '',
      verifiedName: contact.verifiedName || prev.verifiedName || '',
    };
    this.contacts.set(jid, next);
    const chat = this.chats.get(jid);
    if (chat) chat.name = displayNameFor(jid, next);
    this.saveSoon();
    return next;
  }

  ensureChat(jid, nameHint) {
    jid = normalizeJid(jid);
    let chat = this.chats.get(jid);
    if (!chat) {
      chat = {
        jid,
        name: nameHint || displayNameFor(jid, this.contacts.get(jid)),
        unread: 0,
        lastMessage: '',
        lastTime: 0,
        pinned: false,
        archived: false,
        muted: false,
        isGroup: isGroupJid(jid),
      };
      this.chats.set(jid, chat);
    } else if (nameHint && (!chat.name || chat.name.startsWith('+'))) {
      chat.name = nameHint;
    }
    return chat;
  }

  upsertChat(raw) {
    if (!raw?.id) return null;
    const jid = normalizeJid(raw.id);
    if (jid === 'status@broadcast') return null;
    const chat = this.ensureChat(jid, raw.name || undefined);
    if (raw.name) chat.name = raw.name;
    if (typeof raw.unreadCount === 'number') chat.unread = Math.max(0, raw.unreadCount);
    if (raw.conversationTimestamp) {
      const t = Number(raw.conversationTimestamp?.toNumber?.() ?? raw.conversationTimestamp);
      if (t > chat.lastTime) chat.lastTime = t;
    }
    if (raw.pinned) chat.pinned = true;
    if (raw.archived) chat.archived = true;
    this.saveSoon();
    return chat;
  }

  addMessage(message) {
    const jid = normalizeJid(message.jid);
    message.jid = jid;
    const list = this.messages.get(jid) || [];
    const existing = list.findIndex((m) => m.id === message.id);
    if (existing >= 0) {
      const prev = list[existing];
      list[existing] = {
        ...prev,
        ...message,
        reactions: message.reactions?.length ? message.reactions : prev.reactions || [],
        starred: message.starred ?? prev.starred ?? false,
        deleted: message.deleted ?? prev.deleted ?? false,
        mediaUrl: message.mediaUrl || prev.mediaUrl || null,
      };
    } else {
      list.push(message);
      list.sort((a, b) => a.timestamp - b.timestamp);
      if (list.length > MAX_MESSAGES_PER_CHAT) {
        list.splice(0, list.length - MAX_MESSAGES_PER_CHAT);
      }
    }
    this.messages.set(jid, list);

    const chat = this.ensureChat(jid, message.chatName || undefined);
    if (message.timestamp >= chat.lastTime) {
      chat.lastTime = message.timestamp;
      chat.lastMessage = message.preview || message.text || `[${message.type}]`;
      chat.lastFromMe = Boolean(message.fromMe);
    }
    this.saveSoon();
    return message;
  }

  updateMessageStatus(jid, id, status) {
    const list = this.messages.get(normalizeJid(jid)) || [];
    const msg = list.find((m) => m.id === id);
    if (msg) {
      msg.status = status;
      this.saveSoon();
    }
    return msg || null;
  }

  markRead(jid) {
    const chat = this.chats.get(normalizeJid(jid));
    if (chat && chat.unread) {
      chat.unread = 0;
      this.saveSoon();
    }
    return chat || null;
  }

  chatList() {
    return [...this.chats.values()]
      .filter((c) => c.jid !== 'status@broadcast')
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.lastTime - a.lastTime);
  }

  messagesFor(jid) {
    return this.messages.get(normalizeJid(jid)) || [];
  }

  setChatFlags(jid, flags) {
    const chat = this.ensureChat(jid);
    for (const key of ['pinned', 'archived', 'muted']) {
      if (key in flags) chat[key] = Boolean(flags[key]);
    }
    this.saveSoon();
    return chat;
  }

  findMessage(jid, id) {
    return this.messagesFor(jid).find((m) => m.id === id) || null;
  }

  toggleStar(jid, id) {
    const msg = this.findMessage(jid, id);
    if (!msg) return null;
    msg.starred = !msg.starred;
    this.saveSoon();
    return msg;
  }

  addReaction(jid, id, sender, emoji) {
    const msg = this.findMessage(jid, id);
    if (!msg) return null;
    msg.reactions = (msg.reactions || []).filter((r) => r.sender !== sender);
    if (emoji) msg.reactions.push({ sender, emoji });
    this.saveSoon();
    return msg;
  }

  markDeleted(jid, id) {
    const msg = this.findMessage(jid, id);
    if (!msg) return null;
    msg.deleted = true;
    msg.text = '';
    msg.mediaUrl = null;
    this.saveSoon();
    return msg;
  }

  stats() {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const todayTs = Math.floor(today.getTime() / 1000);
    let messages = 0, todayCount = 0, unread = 0, media = 0, starred = 0;
    for (const list of this.messages.values()) {
      messages += list.length;
      for (const m of list) {
        if (m.timestamp >= todayTs) todayCount += 1;
        if (m.mediaUrl) media += 1;
        if (m.starred) starred += 1;
      }
    }
    for (const chat of this.chats.values()) unread += chat.unread || 0;
    return {
      chats: this.chats.size,
      groups: [...this.chats.values()].filter((c) => c.isGroup).length,
      messages, today: todayCount, unread, media, starred,
    };
  }

  clearAll() {
    this.contacts.clear();
    this.chats.clear();
    this.messages.clear();
    this.save();
  }
}

module.exports = { Store, MAX_MESSAGES_PER_CHAT };
