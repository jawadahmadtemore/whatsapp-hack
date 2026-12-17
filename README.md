# WhatsApp Web Clone Pro — Android Termux

A local WhatsApp Web-style dashboard and automation server that runs **on your
Android phone in Termux**. It links your own WhatsApp account as a companion
device using the [Baileys](https://github.com/WhiskeySockets/Baileys) library
(real QR code, real connection — no simulation), and serves a responsive
WhatsApp Web-style interface at `http://localhost:3000`.

> **Important:** Baileys is an *unofficial* WhatsApp client. Use it only with
> your own account, do not send spam or bulk messages, and understand that
> WhatsApp may restrict accounts that break its terms. This project has no
> bulk-messaging or spam features.

## Features

- Real WhatsApp QR code on the local dashboard (Linked Devices scan)
- **Pairing code** login — essential when the dashboard and WhatsApp are on
  the *same* phone (you cannot scan your own screen)
- WhatsApp Web-style responsive UI (chat list + conversation, mobile layout)
- Contact names and profile pictures where WhatsApp provides them
- Real-time incoming messages (Socket.IO), timestamps, read/delivery ticks
- Send/receive text, images, videos, audio and documents
- Search chats, start a new chat by phone number, typing indicators
- Connection status, automatic reconnection, logout & reconnect
- Persistent session (`.wa-auth/`) and local chat history (`data/`)
- Optional safe auto-reply (off by default, per-person cooldown, no groups)
- **v3.2.0:** home screen designed like the original WhatsApp (Android style
  on mobile, WhatsApp Web style on desktop), Python SDK + webhook, password
  login and Docker/Render files for going online later (see DEPLOY.md)
- Dark/light themes, English/Pashto RTL interface, filter chips
  (All/Unread/Groups/Archived), pin/mute/archive chats, message reactions,
  quoted replies, star, copy, delete-for-everyone, voice recording, emoji
  picker, in-chat search with highlighting, contact-info panel with media
  gallery, chat export (TXT/JSON), statistics, keyword automation rules and
  scheduled messages (single chat, stored locally)
- Auto-opens Chrome at `http://localhost:3000` on Termux where Android permits
- Localhost-only by default; optional token if you expose it on your Wi-Fi

## Termux installation

```bash
pkg update && pkg upgrade -y
pkg install nodejs git unzip -y
termux-setup-storage
cd ~
unzip -o ~/storage/downloads/WHATSAPP-WEB-CLONE-v3.2.0.zip
cd whatsapp-web-clone
npm install
npm start
```

Or use the installer script after unzipping:

```bash
bash install.sh
npm start
```

Keep the Termux session running. Chrome should open at
`http://localhost:3000`; if it does not, open that address in Chrome yourself.

### Link your account

**Same phone (recommended): pairing code**

1. On the dashboard, enter your full WhatsApp number with country code
   (digits only, e.g. `9370…`) and tap **Get pairing code**.
2. In WhatsApp: **⋮ Menu → Linked devices → Link a device →
   Link with phone number instead**.
3. Enter the 8-character code shown on the dashboard.

**Second device: QR code**

Open `http://localhost:3000` on another screen (or expose the dashboard on
your Wi-Fi — see Configuration), then in WhatsApp go to
**Linked devices → Link a device** and scan the QR code.

After linking once, the session is saved in `.wa-auth/` and reconnects
automatically on the next `npm start`. **Never share or upload the
`.wa-auth` folder** — anyone with it can access your WhatsApp account.
It is already listed in `.gitignore`.

## Keeping it running on Android

Android may kill Termux in the background. For a stable connection:

- Install Termux and Termux:API from the same source (F-Droid recommended).
- Disable battery optimisation for Termux
  (Android Settings → Apps → Termux → Battery → Unrestricted).
- Start with `bash start.sh` (takes a wake-lock when Termux:API is present).
- If the connection drops, the server reconnects automatically with backoff.

## Configuration (`.env`)

Copy `.env.example` to `.env` only if you need to change defaults:

| Key | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Dashboard port |
| `HOST` | `127.0.0.1` | Bind address. Keep localhost unless you set a token |
| `DASHBOARD_TOKEN` | *(empty)* | Required if `HOST` is not localhost |
| `AUTO_OPEN` | `1` on Termux | Open Chrome automatically |
| `MAX_UPLOAD_MB` | `64` | Largest file you can send |
| `MAX_DOWNLOAD_MB` | `64` | Largest incoming file auto-downloaded |

To view the dashboard from a computer on the same Wi-Fi (useful for QR
scanning with your phone): set `HOST=0.0.0.0` and a strong
`DASHBOARD_TOKEN=…` in `.env`, restart, then open
`http://<phone-ip>:3000/?token=<your-token>` on the computer.
Anyone with that link can read and send your WhatsApp messages — treat it
like a password and turn it off when you are done.

## Python

The WhatsApp connection runs in Node.js (Baileys) because that works
reliably in Termux; your Python programs control it through the API:

```python
from whatsapp_client import WhatsAppClient
wa = WhatsAppClient("http://localhost:3000", api_key="YOUR_API_KEY")
wa.send_text("93700000000", "Salam from Python!")
```

Set `API_KEY` in `.env` first. See `python/example_send.py` and
`python/example_webhook_bot.py` (receives incoming messages in Python via
`WEBHOOK_URL`). No pip packages are required.

## Going online

Read **DEPLOY.md** first: password login, HTTPS, persistent `.wa-auth`
volume, and why free Render hosting loses the session. Test in Termux
before deploying anywhere.

## Project structure

```
whatsapp-web-clone/
├── src/
│   ├── server.js      Express + Socket.IO + REST API
│   ├── whatsapp.js    Baileys connection, QR, pairing, send/receive, media
│   ├── store.js       Local JSON store (contacts, chats, messages)
│   ├── config.js      .env loading and defaults
│   └── utils.js       JID/message parsing helpers
├── public/
│   ├── index.html     Dashboard
│   ├── styles.css     WhatsApp Web-style responsive UI
│   └── app.js         Dashboard logic
├── tests/             node --test unit tests
├── install.sh         Termux installer
├── start.sh           Start with wake-lock
├── .env.example
└── package.json
```

## Commands

```bash
npm start     # run the server
npm test      # unit tests
npm run check # syntax check
```

Requirements: Node.js 20+, an Android phone with Termux (or any Linux/macOS
for development), and your own WhatsApp account.

## Troubleshooting

- **QR code never appears:** check the phone has internet; press
  **Reconnect** on the dashboard; make sure no other copy of the server is
  already running (port 3000 busy → set a different `PORT` in `.env`).
- **Pairing code rejected:** use the full number with country code, digits
  only, and enter the code quickly — codes expire. Request a fresh one.
- **“Another session replaced this connection”:** the same session was
  opened elsewhere. Press **Reconnect** to take over, and run only one copy.
- **Logged out / session invalid:** link again with QR or pairing code.
  To start completely fresh: stop the server, delete `.wa-auth/` and
  `data/store.json`, then `npm start`.
- **Chats missing:** history sync depends on WhatsApp; recent chats appear
  first and new messages arrive in real time. Use **New chat** to message a
  number directly.
- **`npm install` is slow/fails on the phone:** use a stable Wi-Fi
  connection, keep Termux in the foreground, and retry `npm install`.

## Security notes

- The dashboard binds to `127.0.0.1` by default — other devices cannot reach
  it, and the QR code is only shown locally.
- Session files (`.wa-auth/`), chat history (`data/`) and uploads stay on the
  device and are git-ignored.
- No credentials are hardcoded. Do not paste session files or tokens in chat,
  GitHub issues, or screenshots.
- Log out from the dashboard menu to unlink and wipe the local session.

## License

MIT. WhatsApp is a trademark of Meta Platforms, Inc. This project is not
affiliated with or endorsed by WhatsApp or Meta.
