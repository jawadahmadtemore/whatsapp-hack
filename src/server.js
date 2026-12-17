'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const { exec } = require('child_process');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const { Server } = require('socket.io');

const config = require('./config');
const { Store } = require('./store');
const { WhatsAppClient } = require('./whatsapp');
const { isValidJid, phoneToJid, normalizeJid, safeFileName } = require('./utils');

for (const dir of [config.dataDir, config.mediaDir, config.uploadDir]) {
  fs.mkdirSync(dir, { recursive: true });
}

const store = new Store(config.dataDir);
const whatsapp = new WhatsAppClient(config, store);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

// --- optional dashboard token (required when HOST is not localhost) ---
const isLoopback = ['127.0.0.1', 'localhost', '::1'].includes(config.host);
if (!isLoopback && !config.dashboardToken && !config.dashboardPassword) {
  console.error(
    '[server] Refusing to start: HOST is not localhost but no DASHBOARD_PASSWORD or DASHBOARD_TOKEN is set.\n' +
      '         Anyone who can reach this dashboard could read and send your WhatsApp messages.'
  );
  process.exit(1);
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  return ba.length === bb.length && ba.length > 0 && crypto.timingSafeEqual(ba, bb);
}
const sessionSecret =
  config.sessionSecret || config.dashboardPassword || config.dashboardToken || 'local-only';
function makeSessionCookie() {
  const expiry = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const sig = crypto.createHmac('sha256', sessionSecret).update(String(expiry)).digest('hex');
  return `${expiry}.${sig}`;
}
function cookieOk(req) {
  const raw = req.get('cookie') || '';
  const match = raw.match(/(?:^|;\s*)wa_session=([^;]+)/);
  if (!match) return false;
  const [expiry, sig] = decodeURIComponent(match[1]).split('.');
  if (!expiry || Number(expiry) < Date.now()) return false;
  const expected = crypto.createHmac('sha256', sessionSecret).update(String(expiry)).digest('hex');
  return safeEqual(sig, expected);
}
function authOk(req) {
  const header = req.get('authorization') || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (config.apiKey && safeEqual(req.get('x-api-key'), config.apiKey)) return true;
  if (config.apiKey && safeEqual(bearer, config.apiKey)) return true;
  if (config.dashboardToken && safeEqual(bearer, config.dashboardToken)) return true;
  if (config.dashboardToken && safeEqual(req.query.token, config.dashboardToken)) return true;
  if (cookieOk(req)) return true;
  return !config.dashboardToken && !config.dashboardPassword;
}

app.get('/health', (req, res) => {
  res.json({ ok: true, version: '3.2.0', whatsapp: whatsapp.state });
});

app.get('/login', (req, res) => {
  if (!config.dashboardPassword || authOk(req)) return res.redirect('/');
  return res.type('html').send(`<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Login</title>
<style>body{font-family:sans-serif;background:#eae6df;display:flex;align-items:center;justify-content:center;height:100dvh;margin:0}
.card{background:#fff;padding:34px;border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.18);width:min(92vw,360px);text-align:center}
input{width:100%;padding:12px;border:1px solid #d1d7db;border-radius:8px;box-sizing:border-box;margin:14px 0}
button{width:100%;padding:12px;border:0;border-radius:8px;background:#00a884;color:#fff;font-weight:700}
.err{color:#d32f2f;font-size:14px}</style></head><body>
<form class="card" method="post" action="/login"><h2>WhatsApp Web Clone</h2>
<p>Enter the dashboard password.</p>${req.query.error ? '<p class="err">Wrong password.</p>' : ''}
<input type="password" name="password" required autofocus autocomplete="current-password">
<button type="submit">Log in</button></form></body></html>`);
});

app.post('/login', (req, res) => {
  if (config.dashboardPassword && safeEqual(req.body.password, config.dashboardPassword)) {
    res.setHeader(
      'Set-Cookie',
      `wa_session=${encodeURIComponent(makeSessionCookie())}; HttpOnly; Path=/; Max-Age=${7 * 24 * 3600}; SameSite=Lax`
    );
    return res.redirect('/');
  }
  return res.redirect('/login?error=1');
});

app.use((req, res, next) => {
  if (req.path === '/health' || req.path === '/login') return next();
  if (authOk(req)) {
    if (config.dashboardToken && safeEqual(req.query.token, config.dashboardToken)) {
      res.setHeader(
        'Set-Cookie',
        `wa_session=${encodeURIComponent(makeSessionCookie())}; HttpOnly; Path=/; Max-Age=${7 * 24 * 3600}; SameSite=Lax`
      );
    }
    return next();
  }
  if (req.path.startsWith('/api') || req.path.startsWith('/media')) {
    return res.status(401).json({ error: 'Login or a valid API key/token is required.' });
  }
  return res.redirect('/login');
});

app.use(express.static(path.join(config.root, 'public'), { index: 'index.html' }));
app.use(
  '/media',
  express.static(config.mediaDir, {
    fallthrough: false,
    setHeaders(res) {
      res.setHeader('Cache-Control', 'private, max-age=86400');
    },
  })
);

const upload = multer({
  dest: config.uploadDir,
  limits: { fileSize: config.maxUploadBytes, files: 1 },
});

function asyncRoute(handler) {
  return (req, res) => {
    Promise.resolve(handler(req, res)).catch((err) => {
      console.error('[api]', req.method, req.path, err.message);
      if (!res.headersSent) res.status(400).json({ error: err.message || 'Request failed.' });
    });
  };
}

function requireJid(value) {
  const jid = normalizeJid(String(value || ''));
  if (!isValidJid(jid)) throw new Error('Invalid chat id.');
  return jid;
}

app.get('/api/status', (req, res) => {
  res.json({ ...whatsapp.status(), version: '3.2.0' });
});

app.get('/api/chats', (req, res) => {
  res.json({ chats: store.chatList() });
});

app.get('/api/chats/:jid/messages', (req, res) => {
  const jid = requireJid(decodeURIComponent(req.params.jid));
  res.json({ messages: store.messagesFor(jid) });
});

app.post(
  '/api/chats/:jid/read',
  asyncRoute(async (req, res) => {
    const jid = requireJid(decodeURIComponent(req.params.jid));
    await whatsapp.markRead(jid);
    await whatsapp.subscribePresence(jid);
    res.json({ ok: true });
  })
);

app.post(
  '/api/messages',
  asyncRoute(async (req, res) => {
    const jid = requireJid(req.body.jid);
    const message = await whatsapp.sendText(jid, req.body.text, req.body.quotedId);
    res.json({ message });
  })
);

app.post(
  '/api/messages/media',
  upload.single('file'),
  asyncRoute(async (req, res) => {
    try {
      const jid = requireJid(req.body.jid);
      if (!req.file) throw new Error('No file was uploaded.');
      const message = await whatsapp.sendMedia(jid, req.file, req.body.caption || '');
      res.json({ message });
    } finally {
      if (req.file) fs.rm(req.file.path, { force: true }, () => {});
    }
  })
);

app.post(
  '/api/messages/:jid/:id/download',
  asyncRoute(async (req, res) => {
    const jid = requireJid(decodeURIComponent(req.params.jid));
    const message = await whatsapp.downloadStoredMedia(jid, req.params.id);
    res.json({ message });
  })
);

app.post(
  '/api/chats/new',
  asyncRoute(async (req, res) => {
    const jid = phoneToJid(req.body.phone);
    if (!jid) throw new Error('Enter a full phone number with country code.');
    const check = await whatsapp.checkNumber(jid);
    if (!check.exists) throw new Error('That number is not on WhatsApp.');
    const chat = store.ensureChat(check.jid);
    store.saveSoon();
    whatsapp.emitChats();
    res.json({ chat });
  })
);

app.get(
  '/api/avatar',
  asyncRoute(async (req, res) => {
    const jid = requireJid(req.query.jid);
    const url = await whatsapp.profilePicture(jid);
    if (!url) return res.status(404).send('No profile picture.');
    const response = await fetch(url);
    if (!response.ok) return res.status(404).send('No profile picture.');
    res.setHeader('Content-Type', response.headers.get('content-type') || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    const buffer = Buffer.from(await response.arrayBuffer());
    return res.send(buffer);
  })
);

app.post(
  '/api/pairing-code',
  asyncRoute(async (req, res) => {
    const code = await whatsapp.requestPairingCode(req.body.phone);
    res.json({ code });
  })
);

app.post(
  '/api/logout',
  asyncRoute(async (req, res) => {
    await whatsapp.logout();
    res.json({ ok: true });
  })
);

app.post(
  '/api/reconnect',
  asyncRoute(async (req, res) => {
    await whatsapp.reconnect();
    res.json({ ok: true });
  })
);

app.get('/api/automation', (req, res) => {
  res.json({ autoReply: whatsapp.autoReply });
});

app.post('/api/automation', (req, res) => {
  const autoReply = whatsapp.setAutoReply(req.body || {});
  res.json({ autoReply });
});

app.patch('/api/chats/:jid/flags', (req, res) => {
  const jid = requireJid(decodeURIComponent(req.params.jid));
  const chat = store.setChatFlags(jid, req.body || {});
  whatsapp.emitChats();
  res.json({ chat });
});

app.post('/api/messages/:jid/:id/star', (req, res) => {
  const jid = requireJid(decodeURIComponent(req.params.jid));
  const message = store.toggleStar(jid, req.params.id);
  if (!message) return res.status(404).json({ error: 'Message not found.' });
  io.emit('message', message);
  return res.json({ message });
});

app.post(
  '/api/messages/:jid/:id/react',
  asyncRoute(async (req, res) => {
    const jid = requireJid(decodeURIComponent(req.params.jid));
    const message = await whatsapp.sendReaction(jid, req.params.id, req.body.emoji || '');
    res.json({ message });
  })
);

app.post(
  '/api/messages/:jid/:id/delete',
  asyncRoute(async (req, res) => {
    const jid = requireJid(decodeURIComponent(req.params.jid));
    const message = await whatsapp.deleteMessage(jid, req.params.id);
    res.json({ message });
  })
);

app.get('/api/stats', (req, res) => {
  res.json({ stats: store.stats(), status: whatsapp.status() });
});

app.get(
  '/api/contact/:jid',
  asyncRoute(async (req, res) => {
    const jid = requireJid(decodeURIComponent(req.params.jid));
    res.json({ contact: await whatsapp.contactInfo(jid) });
  })
);

app.get('/api/chats/:jid/export', (req, res) => {
  const jid = requireJid(decodeURIComponent(req.params.jid));
  const chat = store.ensureChat(jid);
  const messages = store.messagesFor(jid);
  const safe = (chat.name || jid).replace(/[^A-Za-z0-9_-]/g, '_');
  if (req.query.format === 'json') {
    res.setHeader('Content-Disposition', `attachment; filename="chat-${safe}.json"`);
    return res.json({ chat, exportedAt: new Date().toISOString(), messages });
  }
  const lines = messages.map((m) => {
    const when = new Date(m.timestamp * 1000).toLocaleString();
    const who = m.fromMe ? 'You' : m.senderName || chat.name;
    const body = m.deleted ? '(deleted)' : m.text || `[${m.type}]`;
    return `[${when}] ${who}: ${body}`;
  });
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="chat-${safe}.txt"`);
  return res.send(lines.join('\n'));
});

app.get('/api/scheduled', (req, res) => {
  res.json({ scheduled: whatsapp.scheduled });
});

app.post(
  '/api/scheduled',
  asyncRoute(async (req, res) => {
    const jid = requireJid(req.body.jid);
    const item = whatsapp.addScheduled(jid, req.body.text, req.body.sendAt);
    res.json({ item, scheduled: whatsapp.scheduled });
  })
);

app.delete('/api/scheduled/:id', (req, res) => {
  res.json({ scheduled: whatsapp.cancelScheduled(req.params.id) });
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// Multer / body errors as JSON, not HTML stack pages.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const message =
    err.code === 'LIMIT_FILE_SIZE'
      ? `File is larger than ${Math.round(config.maxUploadBytes / 1024 / 1024)} MB.`
      : err.message || 'Request failed.';
  return res.status(400).json({ error: message });
});

const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e6 });

io.use((socket, next) => {
  const fakeReq = {
    get: (name) => socket.handshake.headers[String(name).toLowerCase()] || '',
    query: {},
  };
  if (config.dashboardToken && socket.handshake.auth?.token === config.dashboardToken) return next();
  if (authOk(fakeReq)) return next();
  return next(new Error('Login required.'));
});

io.on('connection', (socket) => {
  socket.emit('status', whatsapp.status());
  if (whatsapp.qrDataUrl) socket.emit('qr', whatsapp.qrDataUrl);
  socket.emit('chats', store.chatList());
  socket.emit('scheduled', whatsapp.scheduled);

  socket.on('typing', ({ jid, typing } = {}) => {
    if (isValidJid(jid)) whatsapp.sendTyping(jid, Boolean(typing));
  });
});

whatsapp.on('status', (status) => io.emit('status', status));
whatsapp.on('qr', (qr) => io.emit('qr', qr));
whatsapp.on('chats', (chats) => io.emit('chats', chats));
whatsapp.on('message', (message) => {
  io.emit('message', message);
  if (config.webhookUrl && !message.fromMe && !message.deleted) {
    const body = JSON.stringify({ event: 'message', message });
    const headers = { 'Content-Type': 'application/json' };
    if (config.webhookSecret) {
      headers['X-Webhook-Signature'] =
        'sha256=' + crypto.createHmac('sha256', config.webhookSecret).update(body).digest('hex');
    }
    fetch(config.webhookUrl, { method: 'POST', headers, body, signal: AbortSignal.timeout(8000) })
      .catch((err) => console.error('[webhook] delivery failed:', err.message));
  }
});
whatsapp.on('message-status', (data) => io.emit('message-status', data));
whatsapp.on('presence', (data) => io.emit('presence', data));
whatsapp.on('scheduled', (list) => io.emit('scheduled', list));

function openInChrome(url) {
  if (!config.autoOpen) return;
  // Termux:API first, then a direct Chrome intent, then the default browser.
  const commands = [
    `termux-open-url ${url}`,
    `am start -a android.intent.action.VIEW -d ${url} com.android.chrome`,
    `xdg-open ${url}`,
  ];
  const tryNext = (index) => {
    if (index >= commands.length) {
      console.log(`[server] Open this address in Chrome yourself: ${url}`);
      return;
    }
    exec(commands[index], { timeout: 8000 }, (err) => {
      if (err) tryNext(index + 1);
    });
  };
  tryNext(0);
}

server.listen(config.port, config.host, () => {
  const url = `http://localhost:${config.port}`;
  console.log('==============================================');
  console.log(' WhatsApp Web Clone (Termux) v3.2.0');
  console.log(` Dashboard: ${url}`);
  console.log(' Keep this Termux session running.');
  console.log(' Press Ctrl+C to stop.');
  console.log('==============================================');
  whatsapp.start();
  setTimeout(() => openInChrome(url), 1200);
});

function shutdown() {
  console.log('\n[server] stopping…');
  whatsapp.stopped = true;
  store.save();
  try {
    whatsapp.sock?.end(undefined);
  } catch {
    /* ignore */
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
