'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isValidJid,
  phoneToJid,
  normalizeJid,
  parseMessageContent,
  extensionFor,
  safeFileName,
} = require('../src/utils');
const { Store } = require('../src/store');
const fs = require('fs');
const os = require('os');
const path = require('path');

test('phone numbers normalise to WhatsApp JIDs', () => {
  assert.equal(phoneToJid('+93 700 000 000'), '93700000000@s.whatsapp.net');
  assert.equal(phoneToJid('123'), null);
  assert.equal(phoneToJid(''), null);
});

test('JID validation and device stripping', () => {
  assert.equal(isValidJid('93700000000@s.whatsapp.net'), true);
  assert.equal(isValidJid('12345@g.us'), true);
  assert.equal(isValidJid('../../etc/passwd'), false);
  assert.equal(normalizeJid('9370:4@s.whatsapp.net'), '9370@s.whatsapp.net');
});

test('message content parsing', () => {
  assert.deepEqual(parseMessageContent({ conversation: 'hello' }), {
    type: 'text',
    text: 'hello',
  });
  const img = parseMessageContent({
    imageMessage: { caption: 'look', mimetype: 'image/jpeg', fileLength: 123 },
  });
  assert.equal(img.type, 'image');
  assert.equal(img.text, 'look');
  const wrapped = parseMessageContent({
    ephemeralMessage: { message: { conversation: 'secret' } },
  });
  assert.equal(wrapped.text, 'secret');
  assert.equal(parseMessageContent({ protocolMessage: { type: 0 } }), null);
  const reaction = parseMessageContent({
    reactionMessage: { text: '👍', key: { id: 'm1' } },
  });
  assert.equal(reaction.type, 'reaction');
  assert.equal(reaction.targetId, 'm1');
  const quoted = parseMessageContent({
    extendedTextMessage: {
      text: 'reply',
      contextInfo: { stanzaId: 'm0', quotedMessage: { conversation: 'original' } },
    },
  });
  assert.equal(quoted.quoted.text, 'original');
});

test('file helpers are safe', () => {
  assert.equal(extensionFor('image/jpeg; codecs=x', ''), '.jpg');
  assert.equal(extensionFor('', 'report.PDF'), '.pdf');
  assert.equal(safeFileName('../../evil.sh'), 'evil.sh');
  assert.ok(!safeFileName('a/b c.txt').includes('/'));
});

test('store keeps chats, messages and unread state', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-store-'));
  const store = new Store(dir);
  store.upsertContact({ id: '93700000000@s.whatsapp.net', name: 'Test Person' });
  store.addMessage({
    id: 'm1',
    jid: '93700000000@s.whatsapp.net',
    fromMe: false,
    type: 'text',
    text: 'hi',
    preview: 'hi',
    timestamp: 1700000000,
  });
  store.addMessage({
    id: 'm1',
    jid: '93700000000@s.whatsapp.net',
    fromMe: false,
    type: 'text',
    text: 'hi',
    preview: 'hi',
    timestamp: 1700000000,
  });
  assert.equal(store.messagesFor('93700000000@s.whatsapp.net').length, 1);
  const chats = store.chatList();
  assert.equal(chats[0].name, 'Test Person');
  assert.equal(chats[0].lastMessage, 'hi');
  store.save();
  const reopened = new Store(dir);
  assert.equal(reopened.chatList().length, 1);
  const chat = store.setChatFlags('93700000000@s.whatsapp.net', { pinned: true, muted: true });
  assert.equal(chat.pinned, true);
  assert.equal(chat.muted, true);
  const starred = store.toggleStar('93700000000@s.whatsapp.net', 'm1');
  assert.equal(starred.starred, true);
  const reacted = store.addReaction('93700000000@s.whatsapp.net', 'm1', 'me', '❤️');
  assert.equal(reacted.reactions.length, 1);
  const stats = store.stats();
  assert.equal(stats.chats, 1);
  assert.equal(stats.starred, 1);
  fs.rmSync(dir, { recursive: true, force: true });
});
