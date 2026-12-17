"""Send one WhatsApp message from Python.

1. Start the server in Termux:  npm start   (and link WhatsApp first)
2. Set API_KEY in the server .env, then in Termux:
       export WHATSAPP_API_KEY=your-key-here
       python python/example_send.py 93700000000 "Salam from Python!"
"""

import sys

from whatsapp_client import WhatsAppClient


def main() -> None:
    if len(sys.argv) < 3:
        print('Usage: python python/example_send.py <number-with-country-code> "<message>"')
        raise SystemExit(1)
    wa = WhatsAppClient("http://localhost:3000")
    print("Status:", wa.status())
    message = wa.send_text(sys.argv[1], " ".join(sys.argv[2:]))
    print("Sent:", message.get("id"))


if __name__ == "__main__":
    main()
