'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

/** Tiny .env loader (KEY=value lines). Real environment variables win. */
function loadDotEnv() {
  try {
    const text = fs.readFileSync(path.join(ROOT, '.env'), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq < 1) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  } catch {
    // No .env file: defaults below are used.
  }
}

loadDotEnv();

const isTermux = Boolean(
  process.env.TERMUX_VERSION ||
    (process.env.PREFIX && process.env.PREFIX.includes('com.termux'))
);

const config = {
  root: ROOT,
  port: Number(process.env.PORT || 3000),
  // Localhost only by default: the dashboard (and its QR code) must not be
  // reachable by other devices unless the owner explicitly opts in with a token.
  host: process.env.HOST || '127.0.0.1',
  dashboardToken: process.env.DASHBOARD_TOKEN || '',
  dashboardPassword: process.env.DASHBOARD_PASSWORD || '',
  sessionSecret: process.env.SESSION_SECRET || '',
  apiKey: process.env.API_KEY || '',
  webhookUrl: process.env.WEBHOOK_URL || '',
  webhookSecret: process.env.WEBHOOK_SECRET || '',
  autoOpen: process.env.AUTO_OPEN
    ? process.env.AUTO_OPEN !== '0'
    : isTermux,
  isTermux,
  authDir: path.join(ROOT, '.wa-auth'),
  dataDir: path.join(ROOT, 'data'),
  mediaDir: path.join(ROOT, 'data', 'media'),
  uploadDir: path.join(ROOT, 'uploads'),
  maxUploadBytes: Number(process.env.MAX_UPLOAD_MB || 64) * 1024 * 1024,
  maxDownloadBytes: Number(process.env.MAX_DOWNLOAD_MB || 64) * 1024 * 1024,
  // Optional safe automation: OFF unless the owner enables it in the dashboard.
  autoReplyFile: path.join(ROOT, 'data', 'automation.json'),
  scheduledFile: path.join(ROOT, 'data', 'scheduled.json'),
};

module.exports = config;
