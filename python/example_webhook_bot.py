"""Receive WhatsApp messages in Python through a webhook and auto-reply.

Setup:
1. In the server .env set:
       API_KEY=choose-a-long-random-key
       WEBHOOK_URL=http://127.0.0.1:5000/webhook
       WEBHOOK_SECRET=choose-another-random-secret
2. Restart the server (npm start), link WhatsApp.
3. In a second Termux session:
       export WHATSAPP_API_KEY=choose-a-long-random-key
       export WEBHOOK_SECRET=choose-another-random-secret
       python python/example_webhook_bot.py

Rules here are deliberately simple and safe: reply only to people who
message you first, once per person per hour. No bulk sending.
"""

import hashlib
import hmac
import json
import os
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

from whatsapp_client import WhatsAppClient

wa = WhatsAppClient("http://localhost:3000")
SECRET = os.environ.get("WEBHOOK_SECRET", "")
last_reply = {}

RULES = {
    "price": "Salam! Please tell me which product you mean and I will send the price.",
    "salam": "Wa alaikum salam! How can I help you?",
    "سلام": "وعلیکم السلام! څنګه مرسته کولای شم؟",
}


def handle(message: dict) -> None:
    jid = message.get("jid", "")
    text = (message.get("text") or "").strip().lower()
    if not jid or jid.endswith("@g.us") or not text:
        return
    now = time.time()
    if now - last_reply.get(jid, 0) < 3600:
        return
    for keyword, reply in RULES.items():
        if keyword in text:
            last_reply[jid] = now
            wa.send_text(jid, reply)
            print("Replied to", jid)
            return


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):  # noqa: N802 - http.server API
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        if SECRET:
            expected = "sha256=" + hmac.new(SECRET.encode(), body, hashlib.sha256).hexdigest()
            if not hmac.compare_digest(expected, self.headers.get("X-Webhook-Signature", "")):
                self.send_response(401)
                self.end_headers()
                return
        try:
            payload = json.loads(body.decode("utf-8"))
            if payload.get("event") == "message":
                handle(payload.get("message", {}))
        except Exception as exc:  # keep the bot alive on bad payloads
            print("Webhook error:", exc)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"ok")

    def log_message(self, *args):  # quiet
        pass


if __name__ == "__main__":
    print("Python webhook bot listening on http://127.0.0.1:5000/webhook")
    HTTPServer(("127.0.0.1", 5000), Handler).serve_forever()
