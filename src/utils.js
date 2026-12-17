'use strict';

const path = require('path');

const JID_RE = /^[0-9A-Za-z._-]+@(s\.whatsapp\.net|g\.us|lid|newsletter|broadcast)$/;

function isValidJid(jid) {
  return typeof jid === 'string' && JID_RE.test(jid.trim());
}

/** Normalise a phone number (digits, optional +) to a WhatsApp user JID. */
function phoneToJid(input) {
  const digits = String(input || '').replace(/[^0-9]/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  return `${digits}@s.whatsapp.net`;
}

function jidToPhone(jid) {
  if (!jid || !String(jid).endsWith('@s.whatsapp.net')) return '';
  return String(jid).split('@')[0].split(':')[0];
}

/** Strip the device part: 123:4@s.whatsapp.net -> 123@s.whatsapp.net */
function normalizeJid(jid) {
  if (!jid || typeof jid !== 'string') return jid;
  const [user, server] = jid.split('@');
  if (!server) return jid;
  return `${user.split(':')[0]}@${server}`;
}

function isGroupJid(jid) {
  return typeof jid === 'string' && jid.endsWith('@g.us');
}

function displayNameFor(jid, contact) {
  if (contact) {
    const name = contact.name || contact.notify || contact.verifiedName;
    if (name) return name;
  }
  const phone = jidToPhone(jid);
  if (phone) return `+${phone}`;
  if (isGroupJid(jid)) return 'Group';
  return String(jid || 'Unknown').split('@')[0];
}

/** Unwrap ephemeral / view-once / edited wrappers Baileys may deliver. */
function unwrapMessage(message) {
  let msg = message || {};
  for (let i = 0; i < 5; i += 1) {
    const inner =
      msg.ephemeralMessage?.message ||
      msg.viewOnceMessage?.message ||
      msg.viewOnceMessageV2?.message ||
      msg.viewOnceMessageV2Extension?.message ||
      msg.documentWithCaptionMessage?.message ||
      msg.editedMessage?.message?.protocolMessage?.editedMessage;
    if (!inner) break;
    msg = inner;
  }
  return msg;
}

const MEDIA_KEYS = [
  ['imageMessage', 'image'],
  ['videoMessage', 'video'],
  ['audioMessage', 'audio'],
  ['documentMessage', 'document'],
  ['stickerMessage', 'sticker'],
];

/**
 * Turn a raw Baileys message content object into a small, UI-friendly shape.
 * Returns null for protocol/system messages that should not be shown.
 */
function parseMessageContent(rawMessage) {
  const msg = unwrapMessage(rawMessage);
  if (!msg || typeof msg !== 'object') return null;

  if (typeof msg.conversation === 'string') {
    return { type: 'text', text: msg.conversation };
  }
  if (msg.reactionMessage) {
    return {
      type: 'reaction',
      text: msg.reactionMessage.text || '',
      targetId: msg.reactionMessage.key?.id || '',
    };
  }
  const quotedOf = (node) => {
    const ctx = node?.contextInfo;
    if (!ctx?.quotedMessage) return null;
    const q = parseMessageContent(ctx.quotedMessage);
    return {
      id: ctx.stanzaId || '',
      participant: ctx.participant || '',
      text: q ? q.text || `[${q.type}]` : '',
      type: q ? q.type : 'text',
    };
  };
  if (msg.extendedTextMessage?.text) {
    return { type: 'text', text: msg.extendedTextMessage.text, quoted: quotedOf(msg.extendedTextMessage) };
  }
  for (const [key, type] of MEDIA_KEYS) {
    const media = msg[key];
    if (media) {
      return {
        type,
        text: media.caption || '',
        mimetype: media.mimetype || '',
        fileName: media.fileName || '',
        fileLength: Number(media.fileLength || 0) || 0,
        seconds: Number(media.seconds || 0) || 0,
        ptt: Boolean(media.ptt),
        quoted: quotedOf(media),
      };
    }
  }
  if (msg.locationMessage) {
    const { degreesLatitude, degreesLongitude, name } = msg.locationMessage;
    return {
      type: 'location',
      text: name || `${degreesLatitude}, ${degreesLongitude}`,
      latitude: degreesLatitude,
      longitude: degreesLongitude,
    };
  }
  if (msg.contactMessage) {
    return { type: 'contact', text: msg.contactMessage.displayName || 'Contact' };
  }
  if (msg.protocolMessage) return null;
  if (msg.senderKeyDistributionMessage) return null;
  const keys = Object.keys(msg);
  if (!keys.length) return null;
  return { type: 'other', text: `[${keys[0].replace(/Message$/, '')}]` };
}

function extensionFor(mimetype, fileName) {
  if (fileName && path.extname(fileName)) {
    return path.extname(fileName).toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 10);
  }
  const map = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/gif': '.gif',
    'image/webp': '.webp',
    'video/mp4': '.mp4',
    'video/3gpp': '.3gp',
    'audio/ogg': '.ogg',
    'audio/mpeg': '.mp3',
    'audio/mp4': '.m4a',
    'audio/wav': '.wav',
    'application/pdf': '.pdf',
  };
  const base = String(mimetype || '').split(';')[0].trim().toLowerCase();
  return map[base] || '.bin';
}

function safeFileName(name) {
  const base = path.basename(String(name || 'file')).replace(/[^A-Za-z0-9._-]/g, '_');
  return base.slice(0, 120) || 'file';
}

function toTimestampSeconds(value) {
  if (!value) return Math.floor(Date.now() / 1000);
  if (typeof value === 'number') return value > 1e12 ? Math.floor(value / 1000) : value;
  if (typeof value === 'object' && typeof value.toNumber === 'function') {
    return value.toNumber();
  }
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : Math.floor(Date.now() / 1000);
}

module.exports = {
  isValidJid,
  phoneToJid,
  jidToPhone,
  normalizeJid,
  isGroupJid,
  displayNameFor,
  unwrapMessage,
  parseMessageContent,
  extensionFor,
  safeFileName,
  toTimestampSeconds,
};
