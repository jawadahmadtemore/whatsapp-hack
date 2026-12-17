#!/data/data/com.termux/files/usr/bin/bash
# WhatsApp Web Clone — Termux installer
set -e
cd "$(dirname "$0")"

echo "==============================================="
echo " WhatsApp Web Clone — installation"
echo "==============================================="

if command -v pkg >/dev/null 2>&1; then
  echo "[1/3] Updating Termux packages…"
  pkg update -y
  echo "[2/3] Installing Node.js and Git…"
  pkg install -y nodejs git
else
  echo "pkg not found — assuming Node.js is already installed."
fi

echo "Node: $(node -v)"
echo "npm:  $(npm -v)"

echo "[3/3] Installing project dependencies (this can take a few minutes)…"
npm install --omit=dev --no-audit --no-fund

echo ""
echo "Done. Start the dashboard with:"
echo "  npm start"
echo "Then open http://localhost:3000 in Chrome."
