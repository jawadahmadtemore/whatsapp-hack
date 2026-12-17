#!/data/data/com.termux/files/usr/bin/bash
# Start the WhatsApp Web Clone dashboard.
# Keeps the CPU awake while Termux is in the background (if termux-api is present).
cd "$(dirname "$0")"
command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock || true
exec npm start
