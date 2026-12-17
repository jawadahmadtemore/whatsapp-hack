# Going online — read this first

Test everything in Termux first. Only put this online when the local version
works with your account.

## The big warning

This dashboard **is** your WhatsApp account. Anyone who can open it can read
your chats and send messages as you. Before going online you must:

1. Set a strong `DASHBOARD_PASSWORD` (login page) and `SESSION_SECRET`.
2. Set `API_KEY` if Python programs will connect.
3. Serve it over **HTTPS** (Render/VPS reverse proxy does this).
4. Never publish `.wa-auth/`, `.env`, or screenshots of QR/pairing codes.
5. Use only your own account and do not send spam — WhatsApp can restrict
   accounts that use unofficial clients, and datacenter IPs (Render/VPS)
   are more likely to be flagged than your phone's connection.

## Option A: VPS / Docker (recommended for stability)

```bash
cp .env.example .env   # then edit: strong password, secret, API key
docker compose up -d --build
```

The compose file mounts `.wa-auth/` and `data/` as volumes so the session
survives restarts. Put Caddy/Nginx with HTTPS in front of port 3000.
Open the site, log in with your dashboard password, and link WhatsApp with
the QR code (scan with your phone) or pairing code.

## Option B: Render

`render.yaml` is included. Understand the limits first:

- **Free plan sleeps** when idle → WhatsApp disconnects until it wakes.
- **Free disk is ephemeral** → `.wa-auth` is lost on every deploy/restart,
  so you must link again each time.
- A paid instance with a **persistent disk** mounted at the project folder
  (or at least `.wa-auth` + `data`) is needed for a stable session.

Render generates `DASHBOARD_PASSWORD`, `SESSION_SECRET` and `API_KEY` for
you — read them in the Render dashboard (Environment tab), never paste them
in chat or GitHub. The dashboard will ask for that password at `/login`.

## Python online

Your Python code uses the same API from anywhere:

```python
from whatsapp_client import WhatsAppClient
wa = WhatsAppClient("https://your-service.example.com", api_key="YOUR_API_KEY")
wa.send_text("93700000000", "Salam from Python!")
```

Webhooks (`WEBHOOK_URL`) must point to a public HTTPS address of your
Python bot when the server is online.

## Environment variables

| Key | Purpose |
|---|---|
| `HOST` / `PORT` | Bind address/port (`0.0.0.0` online, `127.0.0.1` in Termux) |
| `DASHBOARD_PASSWORD` | Login password for the dashboard |
| `SESSION_SECRET` | Signs login cookies (long random text) |
| `DASHBOARD_TOKEN` | Alternative token access (`?token=…`) |
| `API_KEY` | Key for Python/API clients (`X-API-Key` header) |
| `WEBHOOK_URL` / `WEBHOOK_SECRET` | Send incoming messages to your Python bot |
| `AUTO_OPEN` | Open Chrome on start (Termux only; `0` online) |
