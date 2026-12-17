'use strict';
/* WhatsApp Web Clone Pro dashboard */
const $ = (id) => document.getElementById(id);

const urlToken = new URLSearchParams(location.search).get('token');
if (urlToken) sessionStorage.setItem('dashboardToken', urlToken);
const token = sessionStorage.getItem('dashboardToken') || '';
function withToken(url) {
  return token ? url + (url.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(token) : url;
}
async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(options.body);
  }
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed (' + res.status + ')');
  return data;
}
let toastTimer = null;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3800);
}
function escapeHtml(text) {
  return String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function initialOf(name) {
  const clean = String(name || '?').replace(/^\+/, '').trim();
  return (clean[0] || '?').toUpperCase();
}
function formatTime(ts) {
  return ts ? new Date(ts * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
}
function formatListTime(ts) {
  if (!ts) return '';
  const date = new Date(ts * 1000), now = new Date();
  if (date.toDateString() === now.toDateString()) return formatTime(ts);
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (date.toDateString() === y.toDateString()) return t('yesterday');
  return date.toLocaleDateString([], { day: '2-digit', month: '2-digit', year: 'numeric' });
}
function dayLabel(ts) {
  const date = new Date(ts * 1000), now = new Date();
  if (date.toDateString() === now.toDateString()) return t('today');
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (date.toDateString() === y.toDateString()) return t('yesterday');
  return date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/* ---------------- i18n ---------------- */
const I18N = {
  en: {
    navFeatures: 'Features', navPrivacy: 'Privacy', navPython: 'Python', navHelp: 'Help',
    linkDevice: 'Link device', heroTitle: 'Message privately. Chat freely.',
    heroSub: 'Your own WhatsApp dashboard running locally on your phone in Termux — with Python automation, scheduled messages and full control.',
    featuresTitle: 'Everything you need to chat', fc1t: 'Real chats',
    fc1: 'Text, photos, video, voice notes, documents, reactions and replies — in real time.',
    fc2t: 'Automation', fc2: 'Safe auto-reply and keyword rules, plus scheduled messages. No spam, no bulk sending.',
    fc3: 'Control it from your Python programs with the included SDK and webhook bot.',
    privacyTitle: 'Your session stays with you',
    privacyText: 'The dashboard runs locally in Termux and binds to localhost by default. Your WhatsApp session never leaves this device unless you choose to deploy it online with a strong password.',
    footerNote: 'Not affiliated with WhatsApp or Meta.',
    tagline: 'Your own WhatsApp, running locally on your phone in Termux. Private, fast and fully under your control.',
    feat1: 'Real QR & pairing-code login', feat2: 'Chats, media, voice, reactions & replies',
    feat3: 'Auto-reply rules & scheduled messages', feat4: 'Session stays on this device only',
    theme: 'Theme', waitingQr: 'Waiting for QR code…', step1: 'Open WhatsApp on your phone',
    step2: 'Menu → Linked devices → Link a device', step3: 'Point your phone at this QR code',
    samePhone: 'Same phone? Use a pairing code', phonePh: 'Your number with country code, e.g. 9370…',
    getCode: 'Get pairing code',
    pairingHelp: 'In WhatsApp: Linked devices → Link a device → Link with phone number instead, then enter the code.',
    reconnect: 'Reconnect',
    warn: 'Unofficial client (Baileys). Use only your own account, do not send spam. Never share the .wa-auth folder or QR screenshots.',
    chats: 'Chats', automation: 'Auto', scheduled: 'Later', stats: 'Stats', unread: 'Unread', today: 'Today',
    searchPh: 'Search chats…  (Ctrl+K)', all: 'All', groups: 'Groups', archived: 'Archived',
    noChats: 'No chats here yet. Start a new chat with the + button.',
    welcomeText: 'Select a chat to start messaging. Reactions, replies, voice notes, scheduling and automation are built in.',
    search: 'Search', send: 'Send', newLine: 'New line', contactInfo: 'Contact info', pin: 'Pin', mute: 'Mute',
    archive: 'Archive', media: 'Media', exportChat: 'Export chat', cancel: 'Cancel', replyingTo: 'Replying to',
    searchInChat: 'Search in this chat…', typeMessage: 'Type a message', logout: 'Log out',
    connected: 'Connected', connecting: 'Connecting to WhatsApp…', starting: 'Starting connection…',
    scanQr: 'Scan the QR code, or use a pairing code below.', disconnected: 'Disconnected — reconnecting…',
    loggedOut: 'Logged out. Link again to continue.', yesterday: 'Yesterday', typing: 'typing…',
    recording: 'recording audio…', online: 'online', newChat: 'New chat', startChat: 'Start chat',
    phoneLabel: 'Phone number with country code', save: 'Save', reply: 'Reply', star: 'Star', unstar: 'Unstar',
    copy: 'Copy', delete: 'Delete for everyone', react: 'React', markRead: 'Mark as read',
    unpin: 'Unpin', unmute: 'Unmute', unarchive: 'Unarchive', deletedMsg: 'This message was deleted',
    download: 'Download', noMessages: 'No messages yet. Say hello.', loading: 'Loading…',
    automationTitle: 'Automation center', scheduledTitle: 'Scheduled messages', statsTitle: 'Statistics',
    scheduleMsg: 'Schedule message', copied: 'Copied.', participants: 'participants', noMedia: 'No media in this chat yet.',
  },
  ps: {
    navFeatures: 'امکانات', navPrivacy: 'محرمیت', navPython: 'Python', navHelp: 'مرسته',
    linkDevice: 'وسیله ونښلوئ', heroTitle: 'په شخصي ډول پیغام واستوئ. په ازاد ډول چټ وکړئ.',
    heroSub: 'ستاسو خپل WhatsApp ډېشبورډ په موبایل کې په Termux کې ځایي چلېږي — له Python اتومات، مهالوېش پیغامونو او بشپړ واک سره.',
    featuresTitle: 'د چټ لپاره هر څه', fc1t: 'رښتیني چټونه',
    fc1: 'متن، عکسونه، ویډیو، غږیز پیغامونه، فایلونه، عکس العمل او ځوابونه — په ژوندۍ بڼه.',
    fc2t: 'اتومات', fc2: 'خوندي اتومات ځواب او د کلیمې قواعد، له مهالوېش پیغامونو سره. سپام نشته.',
    fc3: 'له خپلو Python پروګرامونو څخه یې د SDK او Webhook Bot په واسطه وچلوئ.',
    privacyTitle: 'ستاسو سېشن له تاسو سره پاتې کېږي',
    privacyText: 'ډېشبورډ په Termux کې ځایي چلېږي او یوازې په همدې موبایل کې پرانستل کېږي. ستاسو WhatsApp سېشن له دې وسیلې نه وځي، مګر که تاسو یې په قوي پاسورډ آنلاین کړئ.',
    footerNote: 'له WhatsApp یا Meta سره تړاو نه لري.',
    tagline: 'ستاسو خپل WhatsApp، په موبایل کې په Termux کې ځایي چلېږي. شخصي، چټک او بشپړ ستاسو په واک کې.',
    feat1: 'رښتینی QR او Pairing Code ننوتل', feat2: 'چټونه، میډیا، غږ، عکس العمل او ځوابونه',
    feat3: 'اتومات ځواب او مهالوېش پیغامونه', feat4: 'سېشن یوازې په همدې موبایل کې پاتې کېږي',
    theme: 'بڼه', waitingQr: 'QR کوډ ته انتظار…', step1: 'په موبایل کې WhatsApp پرانیزئ',
    step2: 'Menu ← Linked devices ← Link a device', step3: 'کمره دې QR کوډ ته ونیسئ',
    samePhone: 'هماغه موبایل؟ Pairing Code وکاروئ', phonePh: 'شمېره له هېواد کوډ سره، لکه 9370…',
    getCode: 'Pairing Code واخلئ',
    pairingHelp: 'په WhatsApp کې: Linked devices ← Link a device ← Link with phone number instead، بیا کوډ ولیکئ.',
    reconnect: 'بیا نښلول',
    warn: 'دا رسمي WhatsApp نه دی (Baileys). یوازې خپل حساب وکاروئ، سپام مه لېږئ. .wa-auth فولډر او QR سکرین‌شاټ هېچا ته مه ورکوئ.',
    chats: 'چټونه', automation: 'اتومات', scheduled: 'مهالوېش', stats: 'شمېرې', unread: 'نالوستل شوي', today: 'نن',
    searchPh: 'چټونه ولټوئ…', all: 'ټول', groups: 'ګروپونه', archived: 'ارشیف',
    noChats: 'دلته لا چټ نشته. د + په تڼۍ نوی چټ پیل کړئ.',
    welcomeText: 'د پیغام لپاره چټ وټاکئ. عکس العمل، ځواب، غږیز پیغام، مهالوېش او اتومات پکې شته.',
    search: 'لټون', send: 'لېږل', newLine: 'نوې کرښه', contactInfo: 'د اړیکې معلومات', pin: 'پن', mute: 'چوپ',
    archive: 'ارشیف', media: 'میډیا', exportChat: 'چټ صادرول', cancel: 'لغوه', replyingTo: 'ځواب ورکول',
    searchInChat: 'په دې چټ کې ولټوئ…', typeMessage: 'پیغام ولیکئ', logout: 'وتل',
    connected: 'نښلول شوی', connecting: 'WhatsApp ته نښلي…', starting: 'اړیکه پیلېږي…',
    scanQr: 'QR سکېن کړئ یا لاندې Pairing Code وکاروئ.', disconnected: 'پرې شوی — بیا نښلي…',
    loggedOut: 'وتلی یاست. بیا ونښلوئ.', yesterday: 'پرون', typing: 'لیکي…',
    recording: 'غږ ثبتوي…', online: 'آنلاین', newChat: 'نوی چټ', startChat: 'چټ پیل کړئ',
    phoneLabel: 'شمېره له هېواد کوډ سره', save: 'خوندي کول', reply: 'ځواب', star: 'ستوری', unstar: 'ستوری لرې کول',
    copy: 'کاپي', delete: 'د ټولو لپاره حذف', react: 'عکس العمل', markRead: 'لوستل شوی',
    unpin: 'پن لرې کول', unmute: 'غږ چالانول', unarchive: 'له ارشیف ایستل', deletedMsg: 'دا پیغام حذف شوی',
    download: 'ډاونلوډ', noMessages: 'لا پیغام نشته. سلام ووایئ.', loading: 'بارېږي…',
    automationTitle: 'د اتومات مرکز', scheduledTitle: 'مهالوېش پیغامونه', statsTitle: 'شمېرې',
    scheduleMsg: 'پیغام مهالوېش کړئ', copied: 'کاپي شو.', participants: 'ګډونوال', noMedia: 'په دې چټ کې لا میډیا نشته.',
  },
};
let lang = localStorage.getItem('waLang') || 'en';
function t(key) { return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key; }
function applyLang() {
  document.documentElement.lang = lang === 'ps' ? 'ps' : 'en';
  document.documentElement.dir = lang === 'ps' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  $('langLabel').textContent = lang === 'ps' ? 'English' : 'پښتو';
  $('linkLangLabel').textContent = lang === 'ps' ? 'English' : 'پښتو';
  localStorage.setItem('waLang', lang);
  renderChatList();
}
function toggleLang() { lang = lang === 'ps' ? 'en' : 'ps'; applyLang(); }
$('langBtn').addEventListener('click', toggleLang);
$('linkLangBtn').addEventListener('click', toggleLang);

/* theme */
let theme = localStorage.getItem('waThemeV3') || 'light';
function applyTheme() {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem('waThemeV3', theme);
}
function toggleTheme() { theme = theme === 'dark' ? 'light' : 'dark'; applyTheme(); }
$('themeBtn').addEventListener('click', toggleTheme);
$('linkThemeBtn').addEventListener('click', toggleTheme);
applyTheme();

/* ---------------- state ---------------- */
let chats = [], activeJid = null, everOpen = false, filter = 'all';
let currentMessages = [], replyTo = null, scheduledList = [];
const messageIdsInView = new Set();
const socket = io({ auth: token ? { token } : {} });

socket.on('status', applyStatus);
socket.on('qr', (qr) => {
  $('qrImage').src = qr; $('qrImage').hidden = false; $('qrPlaceholder').hidden = true;
});
socket.on('chats', (list) => { chats = list || []; renderChatList(); updateStatsStrip(); if (activeJid) updateChatHeader(); });
socket.on('message', (message) => {
  if (message.jid === activeJid) {
    appendMessage(message, true);
    api('/api/chats/' + encodeURIComponent(activeJid) + '/read', { method: 'POST' }).catch(() => {});
  }
});
socket.on('message-status', ({ id, status }) => {
  const el = document.querySelector('[data-msg-id="' + CSS.escape(id) + '"] .ticks');
  if (el) { el.textContent = ticksFor(status); el.classList.toggle('read', status === 'read' || status === 'played'); }
});
socket.on('presence', ({ jid, presence }) => {
  if (jid !== activeJid) return;
  $('chatPresence').textContent =
    presence === 'composing' ? t('typing') :
    presence === 'recording' ? t('recording') :
    presence === 'available' ? t('online') : '';
});
socket.on('scheduled', (list) => { scheduledList = list || []; updateScheduledBadge(); });
socket.on('connect_error', (err) => toast(err.message));

function applyStatus(status) {
  if (status.me?.name) $('meName').textContent = status.me.name;
  if (status.me?.id) {
    $('meInitial').textContent = initialOf(status.me.name || status.me.id);
    const img = $('meAvatarImg');
    img.onerror = () => { img.hidden = true; };
    img.onload = () => { img.hidden = false; };
    img.src = withToken('/api/avatar?jid=' + encodeURIComponent(status.me.id));
  }
  const labels = {
    starting: t('starting'), qr: t('scanQr'), connecting: t('connecting'),
    open: t('connected'), closed: t('disconnected'), 'logged-out': t('loggedOut'),
  };
  $('linkStatusText').textContent =
    status.lastError && status.state !== 'open' ? status.lastError : (labels[status.state] || status.state);
  $('connStatus').textContent = labels[status.state] || status.state;
  $('connStatus').classList.toggle('offline', status.state !== 'open');
  $('onlineDot').classList.toggle('off', status.state !== 'open');
  if (status.state === 'open') {
    everOpen = true;
    $('linkScreen').hidden = true; $('app').hidden = false;
    refreshStats();
  } else if (!everOpen || status.state === 'qr' || status.state === 'logged-out') {
    $('linkScreen').hidden = false; $('app').hidden = true;
    if (status.state !== 'qr') { $('qrImage').hidden = true; $('qrPlaceholder').hidden = false; }
  }
}

/* ---------------- stats ---------------- */
async function refreshStats() {
  try {
    const { stats } = await api('/api/stats');
    $('statChats').textContent = stats.chats;
    $('statUnread').textContent = stats.unread;
    $('statToday').textContent = stats.today;
    $('welcomeStats').innerHTML =
      [['chats', stats.chats], ['groups', stats.groups], ['today', stats.today], ['unread', stats.unread]]
        .map(([k, v]) => '<div class="stat-card"><b>' + v + '</b><span>' + t(k) + '</span></div>').join('');
  } catch { /* stats are decorative */ }
}
function updateStatsStrip() {
  $('statChats').textContent = chats.length;
  $('statUnread').textContent = chats.reduce((n, c) => n + (c.unread || 0), 0);
}
function updateScheduledBadge() {
  const pending = scheduledList.filter((i) => i.status === 'pending').length;
  $('scheduledBadge').hidden = pending === 0;
  $('scheduledBadge').textContent = pending;
}

/* ---------------- chat list ---------------- */
const AVATAR_COLORS = ['#00a884','#7c4dff','#ef6c00','#00838f','#c2185b','#3949ab','#6d4c41','#00897b'];
function avatarColor(name) {
  let hash = 0;
  for (const ch of String(name || '')) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}
function avatarHtml(chat) {
  return '<div class="avatar" style="background:' + avatarColor(chat.name || chat.jid) + ';color:#fff"><span>' + escapeHtml(initialOf(chat.name)) + '</span>' +
    '<img alt="" loading="lazy" src="' + withToken('/api/avatar?jid=' + encodeURIComponent(chat.jid)) +
    '" onerror="this.remove()"></div>';
}
function renderChatList() {
  const query = $('searchInput').value.trim().toLowerCase();
  const list = chats.filter((chat) => {
    if (filter === 'unread' && !(chat.unread > 0)) return false;
    if (filter === 'groups' && !chat.isGroup) return false;
    if (filter === 'favorites' && !chat.pinned) return false;
    if (filter === 'archived' && !chat.archived) return false;
    if (filter !== 'archived' && chat.archived) return false;
    return !query || (chat.name || '').toLowerCase().includes(query) ||
      chat.jid.toLowerCase().includes(query) || (chat.lastMessage || '').toLowerCase().includes(query);
  });
  $('chatListEmpty').hidden = list.length > 0;
  $('chatList').innerHTML = list.map((chat) => {
    const unread = chat.unread > 0 && chat.jid !== activeJid;
    const flags = (chat.pinned ? '<span class="flag">📌</span>' : '') + (chat.muted ? '<span class="flag">🔕</span>' : '');
    return '<div class="chat-item' + (chat.jid === activeJid ? ' active' : '') + '" role="listitem" data-jid="' + escapeHtml(chat.jid) + '">' +
      avatarHtml(chat) +
      '<div class="chat-item-main"><div class="chat-item-top">' +
      '<span class="chat-item-name">' + escapeHtml(chat.name || chat.jid) + flags + '</span>' +
      '<span class="chat-item-time' + (unread ? ' unread' : '') + '">' + formatListTime(chat.lastTime) + '</span></div>' +
      '<div class="chat-item-bottom"><span class="chat-item-preview">' + escapeHtml(chat.lastMessage || '') + '</span>' +
      (unread ? '<span class="unread-badge">' + (chat.unread > 99 ? '99+' : chat.unread) + '</span>' : '') +
      '</div></div>' +
      '<button class="chat-menu-btn" data-menu="' + escapeHtml(chat.jid) + '" aria-label="Chat options">⌄</button></div>';
  }).join('');
  document.querySelectorAll('.chat-item').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-menu]')) return;
      openChat(el.dataset.jid);
    });
  });
  document.querySelectorAll('[data-menu]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const chat = chats.find((c) => c.jid === btn.dataset.menu);
      if (chat) showChatMenu(chat, e.clientX, e.clientY);
    });
  });
}
$('searchInput').addEventListener('input', renderChatList);
$('filterChips').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-filter]');
  if (!btn) return;
  filter = btn.dataset.filter;
  document.querySelectorAll('#filterChips button').forEach((b) => b.classList.toggle('active', b === btn));
  renderChatList();
});

async function setFlags(jid, flags) {
  try {
    await api('/api/chats/' + encodeURIComponent(jid) + '/flags', { method: 'PATCH', body: flags });
  } catch (err) { toast(err.message); }
}
function showChatMenu(chat, x, y) {
  showContextMenu(x, y, [
    { label: (chat.pinned ? '📌 ' + t('unpin') : '📌 ' + t('pin')), action: () => setFlags(chat.jid, { pinned: !chat.pinned }) },
    { label: (chat.muted ? '🔔 ' + t('unmute') : '🔕 ' + t('mute')), action: () => setFlags(chat.jid, { muted: !chat.muted }) },
    { label: (chat.archived ? '📤 ' + t('unarchive') : '🗄 ' + t('archive')), action: () => setFlags(chat.jid, { archived: !chat.archived }) },
    { label: '✓ ' + t('markRead'), action: () => api('/api/chats/' + encodeURIComponent(chat.jid) + '/read', { method: 'POST' }).catch((e) => toast(e.message)) },
    { label: '⬇ ' + t('exportChat') + ' TXT', action: () => { location.href = withToken('/api/chats/' + encodeURIComponent(chat.jid) + '/export'); } },
  ]);
}

/* ---------------- context menu ---------------- */
function showContextMenu(x, y, items) {
  const menu = $('contextMenu');
  menu.innerHTML = items.map((item, i) =>
    '<button type="button" data-i="' + i + '"' + (item.danger ? ' class="danger"' : '') + '>' + item.label + '</button>').join('');
  menu.hidden = false;
  menu.style.left = Math.min(x, innerWidth - 225) + 'px';
  menu.style.top = Math.min(y, innerHeight - items.length * 46 - 20) + 'px';
  menu.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => { menu.hidden = true; items[Number(btn.dataset.i)].action(); });
  });
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('#contextMenu')) $('contextMenu').hidden = true;
  if (!e.target.closest('#menuBtn')) $('menu').hidden = true;
});

/* ---------------- conversation ---------------- */
function activeChat() { return chats.find((c) => c.jid === activeJid) || { jid: activeJid, name: activeJid }; }
function updateChatHeader() {
  const chat = activeChat();
  $('chatName').textContent = chat.name || chat.jid;
  $('chatInitial').textContent = initialOf(chat.name);
  const img = $('chatAvatarImg');
  img.hidden = true;
  img.onerror = () => { img.hidden = true; };
  img.onload = () => { img.hidden = false; };
  img.src = withToken('/api/avatar?jid=' + encodeURIComponent(chat.jid));
}
async function openChat(jid) {
  activeJid = jid;
  clearReply();
  document.body.classList.add('chat-open');
  $('welcome').hidden = true;
  $('conversation').hidden = false;
  $('chatPresence').textContent = '';
  $('inChatSearch').hidden = true;
  updateChatHeader();
  renderChatList();
  $('messages').innerHTML = '<div class="day-sep">' + t('loading') + '</div>';
  messageIdsInView.clear();
  try {
    const { messages } = await api('/api/chats/' + encodeURIComponent(jid) + '/messages');
    if (activeJid !== jid) return;
    currentMessages = messages;
    renderMessages(messages);
    await api('/api/chats/' + encodeURIComponent(jid) + '/read', { method: 'POST' });
    refreshStats();
  } catch (err) { toast(err.message); }
  $('messageInput').focus();
}
$('backBtn').addEventListener('click', () => document.body.classList.remove('chat-open'));
$('railChats').addEventListener('click', () => {
  document.body.classList.remove('chat-open');
  $('searchInput').focus();
});

function ticksFor(status) {
  return { pending: '◷', sent: '✓', delivered: '✓✓', read: '✓✓', played: '✓✓', error: '!' }[status] || '';
}
function highlight(text, query) {
  const safe = escapeHtml(text);
  if (!query) return safe;
  const idx = safe.toLowerCase().indexOf(query.toLowerCase());
  if (idx < 0) return safe;
  return safe.slice(0, idx) + '<mark>' + safe.slice(idx, idx + query.length) + '</mark>' + safe.slice(idx + query.length);
}
function mediaHtml(message) {
  const label = { image: 'Photo', video: 'Video', audio: 'Audio', document: 'Document', sticker: 'Sticker' }[message.type] || 'File';
  if (!message.mediaUrl) {
    if (message.mediaError) return '<div>' + escapeHtml(message.mediaError) + '</div>';
    return '<button type="button" class="download-btn" data-download="' + escapeHtml(message.id) + '">⬇ ' + t('download') + ' ' + label + '</button>';
  }
  const url = withToken(message.mediaUrl);
  if (message.type === 'image' || message.type === 'sticker')
    return '<a href="' + url + '" target="_blank" rel="noopener"><img class="media" src="' + url + '" alt="Photo" loading="lazy"></a>';
  if (message.type === 'video') return '<video class="media" src="' + url + '" controls preload="metadata"></video>';
  if (message.type === 'audio') return '<audio class="media" src="' + url + '" controls preload="metadata"></audio>';
  const name = message.fileName || label;
  return '<a class="doc-link" href="' + url + '" download="' + escapeHtml(name) + '"><span>📄</span><b>' + escapeHtml(name) + '</b></a>';
}
function bubbleHtml(message, query = '') {
  const isGroup = message.jid.endsWith('@g.us');
  const sender = isGroup && !message.fromMe ? '<div class="sender">' + escapeHtml(message.senderName || '') + '</div>' : '';
  const quoted = message.quoted
    ? '<div class="quoted"><b>' + escapeHtml(message.quoted.participant ? message.quoted.participant.split('@')[0] : '') + '</b>' + escapeHtml(message.quoted.text || '') + '</div>' : '';
  const media = !message.deleted && ['image', 'video', 'audio', 'document', 'sticker'].includes(message.type) ? mediaHtml(message) : '';
  const text = message.deleted
    ? '<span>🚫 ' + t('deletedMsg') + '</span>'
    : message.text ? '<span>' + highlight(message.text, query) + '</span>' : '';
  const ticks = message.fromMe
    ? ' <span class="ticks' + (message.status === 'read' || message.status === 'played' ? ' read' : '') + '">' + ticksFor(message.status) + '</span>' : '';
  const star = message.starred ? ' <span class="star-mark">★</span>' : '';
  const reactions = message.reactions && message.reactions.length
    ? '<div class="reactions-pill">' + message.reactions.map((r) => escapeHtml(r.emoji)).join('') + '</div>' : '';
  const actions = '<div class="msg-actions">' +
    '<button type="button" data-act="react" title="' + t('react') + '">😀</button>' +
    '<button type="button" data-act="reply" title="' + t('reply') + '">↩</button>' +
    '<button type="button" data-act="star" title="' + t('star') + '">' + (message.starred ? '★' : '☆') + '</button>' +
    (message.text ? '<button type="button" data-act="copy" title="' + t('copy') + '">⧉</button>' : '') +
    (message.fromMe && !message.deleted ? '<button type="button" data-act="delete" title="' + t('delete') + '">🗑</button>' : '') +
    '</div>';
  return '<div class="bubble-wrap ' + (message.fromMe ? 'out' : 'in') + '" data-msg-id="' + escapeHtml(message.id) + '">' +
    actions +
    '<div class="bubble' + (message.deleted ? ' deleted' : '') + '">' + sender + quoted + media + text +
    '<span class="meta">' + formatTime(message.timestamp) + star + ticks + '</span></div>' + reactions + '</div>';
}
function bindMessageActions(scope) {
  scope.querySelectorAll('[data-download]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true; btn.textContent = t('loading');
      try {
        const { message } = await api('/api/messages/' + encodeURIComponent(activeJid) + '/' +
          encodeURIComponent(btn.dataset.download) + '/download', { method: 'POST' });
        replaceMessage(message);
      } catch (err) { toast(err.message); btn.disabled = false; btn.textContent = '⬇ ' + t('download'); }
    });
  });
  scope.querySelectorAll('.bubble-wrap').forEach((wrap) => {
    wrap.addEventListener('click', (e) => {
      if (e.target.closest('.msg-actions') || e.target.closest('a,button,video,audio')) return;
      document.querySelectorAll('.bubble-wrap.show-actions').forEach((w) => { if (w !== wrap) w.classList.remove('show-actions'); });
      wrap.classList.toggle('show-actions');
    });
    wrap.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const id = wrap.dataset.msgId;
        const message = currentMessages.find((m) => m.id === id);
        const act = btn.dataset.act;
        try {
          if (act === 'reply' && message) setReply(message);
          if (act === 'copy' && message) { await navigator.clipboard.writeText(message.text || ''); toast(t('copied')); }
          if (act === 'star') {
            const { message: updated } = await api('/api/messages/' + encodeURIComponent(activeJid) + '/' + encodeURIComponent(id) + '/star', { method: 'POST' });
            replaceMessage(updated);
          }
          if (act === 'delete') {
            const ok = await showDialog(t('delete'), '<p class="hint">' + t('delete') + '?</p>', t('delete'));
            if (ok) {
              const { message: updated } = await api('/api/messages/' + encodeURIComponent(activeJid) + '/' + encodeURIComponent(id) + '/delete', { method: 'POST' });
              replaceMessage(updated);
            }
          }
          if (act === 'react') {
            const emojis = ['❤️', '👍', '😂', '😮', '😢', '🙏', '🔥', ''];
            showContextMenu(e.clientX, e.clientY, emojis.map((emoji) => ({
              label: emoji || '✕',
              action: async () => {
                try {
                  const { message: updated } = await api('/api/messages/' + encodeURIComponent(activeJid) + '/' +
                    encodeURIComponent(id) + '/react', { method: 'POST', body: { emoji } });
                  replaceMessage(updated);
                } catch (err) { toast(err.message); }
              },
            })));
          }
        } catch (err) { toast(err.message); }
      });
    });
  });
}
function renderMessages(messages, query = '') {
  const box = $('messages');
  let html = '', lastDay = '';
  for (const message of messages) {
    const day = dayLabel(message.timestamp);
    if (day !== lastDay) { html += '<div class="day-sep">' + escapeHtml(day) + '</div>'; lastDay = day; }
    html += bubbleHtml(message, query);
    messageIdsInView.add(message.id);
  }
  box.innerHTML = html || '<div class="day-sep">' + t('noMessages') + '</div>';
  bindMessageActions(box);
  box.scrollTop = box.scrollHeight;
}
function replaceMessage(message) {
  const idx = currentMessages.findIndex((m) => m.id === message.id);
  if (idx >= 0) currentMessages[idx] = message; else currentMessages.push(message);
  const el = document.querySelector('[data-msg-id="' + CSS.escape(message.id) + '"]');
  if (!el) return appendMessage(message, true);
  const tmp = document.createElement('div');
  tmp.innerHTML = bubbleHtml(message);
  el.replaceWith(tmp.firstChild);
  bindMessageActions($('messages'));
}
function appendMessage(message, scroll) {
  if (messageIdsInView.has(message.id)) { replaceMessage(message); return; }
  messageIdsInView.add(message.id);
  currentMessages.push(message);
  const box = $('messages');
  const empty = box.querySelector('.day-sep');
  if (empty && currentMessages.length === 1) box.innerHTML = '';
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 180;
  box.insertAdjacentHTML('beforeend', bubbleHtml(message));
  bindMessageActions(box);
  if (scroll && (nearBottom || message.fromMe)) box.scrollTop = box.scrollHeight;
}
$('messages').addEventListener('scroll', () => {
  const box = $('messages');
  $('scrollDownBtn').hidden = box.scrollHeight - box.scrollTop - box.clientHeight < 240;
});
$('scrollDownBtn').addEventListener('click', () => {
  $('messages').scrollTo({ top: $('messages').scrollHeight, behavior: 'smooth' });
});

/* in-chat search */
$('chatSearchBtn').addEventListener('click', () => {
  $('inChatSearch').hidden = !$('inChatSearch').hidden;
  if (!$('inChatSearch').hidden) $('inChatSearchInput').focus();
  else renderMessages(currentMessages);
});
$('inChatSearchClose').addEventListener('click', () => {
  $('inChatSearch').hidden = true;
  $('inChatSearchInput').value = '';
  renderMessages(currentMessages);
});
$('inChatSearchInput').addEventListener('input', () => {
  const q = $('inChatSearchInput').value.trim();
  const matches = q ? currentMessages.filter((m) => (m.text || '').toLowerCase().includes(q.toLowerCase())) : currentMessages;
  $('inChatSearchCount').textContent = q ? matches.length + '' : '';
  renderMessages(matches, q);
});

/* reply */
function setReply(message) {
  replyTo = message;
  $('replyBarPreview').textContent = message.text || '[' + message.type + ']';
  $('replyBar').hidden = false;
  $('messageInput').focus();
  updateComposerButtons();
}
function clearReply() { replyTo = null; $('replyBar').hidden = true; }
$('replyBarClose').addEventListener('click', clearReply);

/* ---------------- composer ---------------- */
const messageInput = $('messageInput'), fileInput = $('fileInput');
let typingTimer = null;
function updateComposerButtons() {
  const has = messageInput.value.trim().length > 0 || fileInput.files.length > 0;
  $('sendBtn').hidden = !has;
  $('micBtn').hidden = has;
}
messageInput.addEventListener('input', () => {
  messageInput.style.height = 'auto';
  messageInput.style.height = Math.min(messageInput.scrollHeight, 126) + 'px';
  updateComposerButtons();
  if (!activeJid) return;
  socket.emit('typing', { jid: activeJid, typing: true });
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => socket.emit('typing', { jid: activeJid, typing: false }), 2500);
});
messageInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('composer').requestSubmit(); }
});
fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  $('fileChip').hidden = !file;
  if (file) $('fileChipName').textContent = file.name;
  updateComposerButtons();
});
$('fileChipRemove').addEventListener('click', () => {
  fileInput.value = ''; $('fileChip').hidden = true; updateComposerButtons();
});
$('composer').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!activeJid) return;
  const text = messageInput.value.trim();
  const file = fileInput.files[0];
  if (!text && !file) return;
  $('sendBtn').disabled = true;
  try {
    if (file) {
      const form = new FormData();
      form.append('jid', activeJid); form.append('caption', text); form.append('file', file);
      const { message } = await api('/api/messages/media', { method: 'POST', body: form });
      if (message) appendMessage(message, true);
      fileInput.value = ''; $('fileChip').hidden = true;
    } else {
      const { message } = await api('/api/messages', {
        method: 'POST', body: { jid: activeJid, text, quotedId: replyTo?.id },
      });
      if (message) appendMessage(message, true);
    }
    messageInput.value = ''; messageInput.style.height = 'auto';
    clearReply(); updateComposerButtons();
    socket.emit('typing', { jid: activeJid, typing: false });
  } catch (err) { toast(err.message); }
  finally { $('sendBtn').disabled = false; messageInput.focus(); }
});

/* emoji */
const EMOJIS = ['😀','😂','🤣','😊','😍','😘','😎','🤔','😴','😢','😭','😡','🥳','🤲','🙏','👍','👎','👏','🔥','❤️','💚','💯','✅','⭐','🎉','🌙','☀️','🍞','☕','⚽','📱','💻','🚗','🏠','📚','✈️','🇦🇫'];
$('emojiPanel').innerHTML = EMOJIS.map((e) => '<button type="button">' + e + '</button>').join('');
$('emojiPanel').addEventListener('click', (e) => {
  if (e.target.tagName !== 'BUTTON') return;
  messageInput.value += e.target.textContent;
  messageInput.dispatchEvent(new Event('input'));
  messageInput.focus();
});
$('emojiBtn').addEventListener('click', () => { $('emojiPanel').hidden = !$('emojiPanel').hidden; });

/* voice recording */
let recorder = null, recChunks = [], recStarted = 0, recTimer = null, recCancelled = false;
$('micBtn').addEventListener('click', async () => {
  if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = ['audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/mp4']
      .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
    recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    recChunks = []; recCancelled = false;
    recorder.ondataavailable = (e) => { if (e.data.size) recChunks.push(e.data); };
    recorder.onstop = async () => {
      stream.getTracks().forEach((tr) => tr.stop());
      clearInterval(recTimer);
      $('recordingBar').hidden = true;
      messageInput.hidden = false;
      $('micBtn').classList.remove('recording');
      if (recCancelled || !recChunks.length) return;
      const type = recorder.mimeType || 'audio/webm';
      const ext = type.includes('ogg') ? 'ogg' : type.includes('mp4') ? 'm4a' : 'webm';
      const file = new File(recChunks, 'voice.' + ext, { type });
      const form = new FormData();
      form.append('jid', activeJid); form.append('caption', ''); form.append('file', file);
      try {
        const { message } = await api('/api/messages/media', { method: 'POST', body: form });
        if (message) appendMessage(message, true);
      } catch (err) { toast(err.message); }
    };
    recorder.start();
    recStarted = Date.now();
    $('recordingBar').hidden = false;
    messageInput.hidden = true;
    $('micBtn').classList.add('recording');
    $('recordingTime').textContent = '0:00';
    recTimer = setInterval(() => {
      const sec = Math.floor((Date.now() - recStarted) / 1000);
      $('recordingTime').textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
      if (sec >= 300 && recorder.state === 'recording') recorder.stop();
    }, 500);
    toast(lang === 'ps' ? 'ثبتېږي… د لېږلو لپاره بیا مایک کېکاږئ' : 'Recording… tap mic again to send');
  } catch {
    toast(lang === 'ps' ? 'مایک ته اجازه ورکړئ' : 'Microphone permission is needed for voice messages.');
  }
});
$('recordingCancel').addEventListener('click', () => {
  recCancelled = true;
  if (recorder && recorder.state === 'recording') recorder.stop();
});

/* ---------------- dialogs ---------------- */
let dialogResolve = null;
function showDialog(title, bodyHtml, okText = 'OK') {
  $('dialogTitle').textContent = title;
  $('dialogBody').innerHTML = bodyHtml;
  $('dialogOk').textContent = okText;
  $('dialogBackdrop').hidden = false;
  return new Promise((resolve) => { dialogResolve = resolve; });
}
function closeDialog(value) {
  $('dialogBackdrop').hidden = true;
  if (dialogResolve) dialogResolve(value);
  dialogResolve = null;
}
$('dialogCancel').addEventListener('click', () => closeDialog(false));
$('dialogOk').addEventListener('click', () => closeDialog(true));
$('dialogBackdrop').addEventListener('click', (e) => { if (e.target === $('dialogBackdrop')) closeDialog(false); });

$('newChatBtn').addEventListener('click', async () => {
  const promise = showDialog(t('newChat'),
    '<label for="newChatPhone">' + t('phoneLabel') + '</label>' +
    '<input id="newChatPhone" type="tel" inputmode="tel" placeholder="9370…">', t('startChat'));
  setTimeout(() => $('newChatPhone')?.focus(), 60);
  if (!(await promise)) return;
  try {
    const { chat } = await api('/api/chats/new', { method: 'POST', body: { phone: $('newChatPhone').value } });
    openChat(chat.jid);
  } catch (err) { toast(err.message); }
});

/* automation center */
async function openAutomation() {
  let settings;
  try { settings = (await api('/api/automation')).autoReply; }
  catch (err) { toast(err.message); return; }
  const rules = [...(settings.rules || [])];
  const promise = showDialog(t('automationTitle'),
    '<p class="hint">' + (lang === 'ps'
      ? 'اتومات ځواب یوازې شخصي چټونو ته، په ټاکلي وخت کې یو ځل. ګروپونو او ډله‌ییز پیغامونو ته نه.'
      : 'Replies once per person within the cooldown. Individual chats only — never groups, never bulk.') + '</p>' +
    '<div class="check-row"><input id="autoEnabled" type="checkbox"' + (settings.enabled ? ' checked' : '') +
    '><label for="autoEnabled" style="margin:0">' + (lang === 'ps' ? 'اتومات ځواب چالان' : 'Enable auto-reply') + '</label></div>' +
    '<label for="autoMessage">' + (lang === 'ps' ? 'د ځواب پیغام' : 'Reply message') + '</label>' +
    '<textarea id="autoMessage" rows="3">' + escapeHtml(settings.message) + '</textarea>' +
    '<label for="autoCooldown">' + (lang === 'ps' ? 'د هر کس لپاره ځنډ (دقیقې)' : 'Cooldown per person (minutes)') + '</label>' +
    '<input id="autoCooldown" type="number" min="5" max="1440" value="' + settings.cooldownMinutes + '">' +
    '<label>' + (lang === 'ps' ? 'د کلیمې قواعد (که پیغام دا کلیمه ولري)' : 'Keyword rules (if a message contains the keyword)') + '</label>' +
    '<div id="rulesList" class="list-rows"></div>' +
    '<div style="display:flex;gap:8px;margin-top:10px">' +
    '<input id="ruleKeyword" type="text" placeholder="price" style="flex:1">' +
    '<input id="ruleResponse" type="text" placeholder="…" style="flex:2">' +
    '<button type="button" id="ruleAdd" class="ghost-btn">+</button></div>', t('save'));
  const renderRules = () => {
    $('rulesList').innerHTML = rules.map((r, i) =>
      '<div class="list-row"><div class="list-row-main"><b>' + escapeHtml(r.keyword) + '</b><span>' +
      escapeHtml(r.response) + '</span></div><button type="button" data-rule="' + i + '">✕</button></div>').join('') ||
      '<p class="hint">—</p>';
    $('rulesList').querySelectorAll('[data-rule]').forEach((btn) =>
      btn.addEventListener('click', () => { rules.splice(Number(btn.dataset.rule), 1); renderRules(); }));
  };
  renderRules();
  $('ruleAdd').addEventListener('click', () => {
    const keyword = $('ruleKeyword').value.trim(), response = $('ruleResponse').value.trim();
    if (!keyword || !response) return;
    rules.push({ keyword, response });
    $('ruleKeyword').value = ''; $('ruleResponse').value = '';
    renderRules();
  });
  if (!(await promise)) return;
  try {
    await api('/api/automation', {
      method: 'POST',
      body: {
        enabled: $('autoEnabled').checked, message: $('autoMessage').value,
        cooldownMinutes: Number($('autoCooldown').value) || 60, rules,
      },
    });
    toast(t('save') + ' ✓');
  } catch (err) { toast(err.message); }
}
$('railAutomation').addEventListener('click', openAutomation);
$('menuAutomation').addEventListener('click', openAutomation);

/* scheduled */
async function openScheduled(prefillJid) {
  try { scheduledList = (await api('/api/scheduled')).scheduled; } catch { /* keep cache */ }
  const options = chats.filter((c) => !c.archived)
    .map((c) => '<option value="' + escapeHtml(c.jid) + '"' + (c.jid === (prefillJid || activeJid) ? ' selected' : '') + '>' + escapeHtml(c.name || c.jid) + '</option>').join('');
  const promise = showDialog(t('scheduledTitle'),
    '<label>' + t('chats') + '</label><select id="schChat">' + options + '</select>' +
    '<label>' + (lang === 'ps' ? 'پیغام' : 'Message') + '</label><textarea id="schText" rows="3"></textarea>' +
    '<label>' + (lang === 'ps' ? 'وخت' : 'Date & time') + '</label><input id="schWhen" type="datetime-local">' +
    '<div id="schList" class="list-rows"></div>', t('scheduleMsg'));
  const renderList = () => {
    $('schList').innerHTML = scheduledList.slice().reverse().map((item) => {
      const chat = chats.find((c) => c.jid === item.jid);
      return '<div class="list-row"><div class="list-row-main"><b>' + escapeHtml(item.text) + '</b><span>' +
        escapeHtml(chat?.name || item.jid) + ' · ' + new Date(item.sendAt).toLocaleString() + '</span></div>' +
        '<span class="badge-status ' + item.status + '">' + item.status + '</span>' +
        (item.status === 'pending' ? '<button type="button" data-sch="' + item.id + '">✕</button>' : '') + '</div>';
    }).join('') || '<p class="hint">—</p>';
    $('schList').querySelectorAll('[data-sch]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        scheduledList = (await api('/api/scheduled/' + btn.dataset.sch, { method: 'DELETE' })).scheduled;
        updateScheduledBadge(); renderList();
      }));
  };
  renderList();
  if (!(await promise)) return;
  try {
    const when = new Date($('schWhen').value).getTime();
    const result = await api('/api/scheduled', {
      method: 'POST',
      body: { jid: $('schChat').value, text: $('schText').value, sendAt: when },
    });
    scheduledList = result.scheduled;
    updateScheduledBadge();
    toast(t('scheduledTitle') + ' ✓');
  } catch (err) { toast(err.message); }
}
$('railScheduled').addEventListener('click', () => openScheduled());
$('menuScheduled').addEventListener('click', () => openScheduled());
$('scheduleBtn').addEventListener('click', () => openScheduled(activeJid));

/* stats */
$('railStats').addEventListener('click', async () => {
  try {
    const { stats } = await api('/api/stats');
    const cards = [
      ['chats', stats.chats], ['groups', stats.groups], ['unread', stats.unread],
      ['today', stats.today], [lang === 'ps' ? 'ټول پیغامونه' : 'All messages', stats.messages],
      [lang === 'ps' ? 'میډیا' : 'Media', stats.media],
    ];
    showDialog(t('statsTitle'),
      '<div class="stats-grid">' + cards.map(([k, v]) =>
        '<div class="stat-card"><b>' + v + '</b><span>' + (I18N[lang][k] || k) + '</span></div>').join('') + '</div>', 'OK');
  } catch (err) { toast(err.message); }
});

/* info panel */
async function openInfo() {
  if (!activeJid) return;
  const chat = activeChat();
  $('infoPanel').hidden = false;
  $('infoName').textContent = chat.name || chat.jid;
  $('infoInitial').textContent = initialOf(chat.name);
  $('infoSub').textContent = chat.jid.endsWith('@s.whatsapp.net') ? '+' + chat.jid.split('@')[0] : chat.jid;
  $('infoAbout').textContent = '';
  const img = $('infoAvatarImg');
  img.hidden = true;
  img.onerror = () => { img.hidden = true; };
  img.onload = () => { img.hidden = false; };
  img.src = withToken('/api/avatar?jid=' + encodeURIComponent(chat.jid));
  $('exportTxt').href = withToken('/api/chats/' + encodeURIComponent(chat.jid) + '/export');
  $('exportJson').href = withToken('/api/chats/' + encodeURIComponent(chat.jid) + '/export?format=json');
  const syncToggles = () => {
    const c = activeChat();
    $('infoPin').classList.toggle('on', Boolean(c.pinned));
    $('infoMute').classList.toggle('on', Boolean(c.muted));
    $('infoArchive').classList.toggle('on', Boolean(c.archived));
  };
  syncToggles();
  $('infoPin').onclick = async () => { await setFlags(chat.jid, { pinned: !activeChat().pinned }); syncToggles(); };
  $('infoMute').onclick = async () => { await setFlags(chat.jid, { muted: !activeChat().muted }); syncToggles(); };
  $('infoArchive').onclick = async () => { await setFlags(chat.jid, { archived: !activeChat().archived }); syncToggles(); };
  const media = currentMessages.filter((m) => m.mediaUrl && ['image', 'video'].includes(m.type));
  $('infoMedia').innerHTML = media.length
    ? media.slice(-18).reverse().map((m) => m.type === 'image'
        ? '<img src="' + withToken(m.mediaUrl) + '" alt="" loading="lazy">'
        : '<video src="' + withToken(m.mediaUrl) + '" preload="metadata"></video>').join('')
    : '<div class="none">' + t('noMedia') + '</div>';
  try {
    const { contact } = await api('/api/contact/' + encodeURIComponent(chat.jid));
    if (contact.about) $('infoAbout').textContent = contact.about;
    if (contact.description) $('infoAbout').textContent = contact.description;
    if (contact.participants) $('infoSub').textContent = contact.participants + ' ' + t('participants');
    if (contact.name) $('infoName').textContent = contact.name;
  } catch { /* best effort */ }
}
$('infoBtn').addEventListener('click', openInfo);
$('chatTitleBtn').addEventListener('click', openInfo);
$('infoClose').addEventListener('click', () => { $('infoPanel').hidden = true; });

$('menuTheme').addEventListener('click', toggleTheme);
$('menuLang').addEventListener('click', toggleLang);
$('fabNewChat').addEventListener('click', () => $('newChatBtn').click());
$('welcomeNewChat').addEventListener('click', () => $('newChatBtn').click());
$('menuStats').addEventListener('click', () => $('railStats').click());

/* menu / session */
$('menuBtn').addEventListener('click', (e) => { e.stopPropagation(); $('menu').hidden = !$('menu').hidden; });
async function reconnect() {
  try { await api('/api/reconnect', { method: 'POST' }); toast(t('reconnect') + '…'); }
  catch (err) { toast(err.message); }
}
$('menuReconnect').addEventListener('click', reconnect);
$('linkReconnect').addEventListener('click', reconnect);
$('menuExportAll').addEventListener('click', () => {
  if (activeJid) location.href = withToken('/api/chats/' + encodeURIComponent(activeJid) + '/export');
  else toast(t('chats'));
});
$('menuLogout').addEventListener('click', async () => {
  const ok = await showDialog(t('logout'),
    '<p class="hint">' + (lang === 'ps'
      ? 'WhatsApp به له دې ډېشبورډ څخه پرې شي او ځایي سېشن او تاریخچه به حذف شي.'
      : 'This unlinks WhatsApp from this dashboard and deletes the local session and chat history on this device.') + '</p>',
    t('logout'));
  if (!ok) return;
  try {
    everOpen = false; activeJid = null;
    document.body.classList.remove('chat-open');
    await api('/api/logout', { method: 'POST' });
  } catch (err) { toast(err.message); }
});

/* pairing */
$('pairingForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const phone = $('pairingPhone').value.trim();
  if (!phone) return;
  $('pairingButton').disabled = true;
  try {
    const { code } = await api('/api/pairing-code', { method: 'POST', body: { phone } });
    $('pairingCode').textContent = code;
    $('pairingCode').hidden = false;
  } catch (err) { toast(err.message); }
  finally { $('pairingButton').disabled = false; }
});

/* keyboard */
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    document.body.classList.remove('chat-open');
    $('searchInput').focus();
  }
  if (e.key === 'Escape') {
    $('contextMenu').hidden = true;
    $('infoPanel').hidden = true;
    $('emojiPanel').hidden = true;
    if (!$('dialogBackdrop').hidden) closeDialog(false);
  }
});

/* boot */
applyLang();
updateComposerButtons();
api('/api/status').then(applyStatus).catch(() => {});
api('/api/chats').then(({ chats: list }) => { chats = list; renderChatList(); updateStatsStrip(); }).catch(() => {});
api('/api/scheduled').then(({ scheduled }) => { scheduledList = scheduled; updateScheduledBadge(); }).catch(() => {});
