"""Python client for the WhatsApp Web Clone server.

The WhatsApp connection itself runs in Node.js (Baileys) because that is the
library that works reliably in Android Termux. This client lets your Python
programs use it through the local REST API — no extra pip packages needed.

Example:
    from whatsapp_client import WhatsAppClient

    wa = WhatsAppClient("http://localhost:3000", api_key="YOUR_API_KEY")
    print(wa.status())
    wa.send_text("93700000000", "Salam from Python!")
"""

from __future__ import annotations

import json
import mimetypes
import os
import urllib.error
import urllib.request
import uuid


class WhatsAppError(RuntimeError):
    pass


def phone_to_jid(phone: str) -> str:
    digits = "".join(ch for ch in str(phone) if ch.isdigit())
    if not 7 <= len(digits) <= 15:
        raise ValueError("Use a full phone number with country code, digits only.")
    return f"{digits}@s.whatsapp.net"


def _jid(value: str) -> str:
    return value if "@" in str(value) else phone_to_jid(value)


class WhatsAppClient:
    def __init__(self, base_url: str = "http://localhost:3000", api_key: str = ""):
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key or os.environ.get("WHATSAPP_API_KEY", "")

    # -- low level -----------------------------------------------------
    def _request(self, method: str, path: str, body=None, raw=None, content_type=None):
        url = self.base_url + path
        headers = {}
        if self.api_key:
            headers["X-API-Key"] = self.api_key
        data = raw
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        elif content_type:
            headers["Content-Type"] = content_type
        request = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                payload = response.read().decode("utf-8", "replace")
                return json.loads(payload) if payload else {}
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", "replace")
            try:
                detail = json.loads(detail).get("error", detail)
            except Exception:
                pass
            raise WhatsAppError(f"{exc.code}: {detail}") from exc
        except urllib.error.URLError as exc:
            raise WhatsAppError(f"Cannot reach {self.base_url}: {exc.reason}") from exc

    # -- API -----------------------------------------------------------
    def health(self):
        return self._request("GET", "/health")

    def status(self):
        return self._request("GET", "/api/status")

    def chats(self):
        return self._request("GET", "/api/chats")["chats"]

    def messages(self, chat: str):
        from urllib.parse import quote

        return self._request("GET", f"/api/chats/{quote(_jid(chat), safe='')}/messages")["messages"]

    def send_text(self, chat: str, text: str, quoted_id: str = ""):
        body = {"jid": _jid(chat), "text": text}
        if quoted_id:
            body["quotedId"] = quoted_id
        return self._request("POST", "/api/messages", body)["message"]

    def send_file(self, chat: str, file_path: str, caption: str = ""):
        boundary = "----wa" + uuid.uuid4().hex
        filename = os.path.basename(file_path)
        mime = mimetypes.guess_type(filename)[0] or "application/octet-stream"
        with open(file_path, "rb") as handle:
            file_bytes = handle.read()
        parts = []
        for name, value in (("jid", _jid(chat)), ("caption", caption)):
            parts.append(
                f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n".encode()
            )
        parts.append(
            (
                f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; "
                f"filename=\"{filename}\"\r\nContent-Type: {mime}\r\n\r\n"
            ).encode()
            + file_bytes
            + b"\r\n"
        )
        parts.append(f"--{boundary}--\r\n".encode())
        return self._request(
            "POST",
            "/api/messages/media",
            raw=b"".join(parts),
            content_type=f"multipart/form-data; boundary={boundary}",
        )["message"]

    def schedule_text(self, chat: str, text: str, send_at_ms: int):
        return self._request(
            "POST", "/api/scheduled", {"jid": _jid(chat), "text": text, "sendAt": int(send_at_ms)}
        )["item"]

    def scheduled(self):
        return self._request("GET", "/api/scheduled")["scheduled"]

    def stats(self):
        return self._request("GET", "/api/stats")["stats"]

    def automation(self):
        return self._request("GET", "/api/automation")["autoReply"]

    def set_automation(self, enabled: bool, message: str, cooldown_minutes: int = 60, rules=None):
        return self._request(
            "POST",
            "/api/automation",
            {
                "enabled": enabled,
                "message": message,
                "cooldownMinutes": cooldown_minutes,
                "rules": rules or [],
            },
        )["autoReply"]
