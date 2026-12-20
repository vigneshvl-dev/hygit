"""
HYGIT Local Antigravity SDK Runtime Sidecar
Uses google.antigravity (Agent, LocalAgentConfig) on http://127.0.0.1:4001.
Never hardcode API keys; set GEMINI_API_KEY in the shell environment.
"""

import asyncio
import json
import os
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer

HOST = os.environ.get("HYGIT_BRIDGE_HOST", "127.0.0.1")
PORT = int(os.environ.get("HYGIT_BRIDGE_PORT", "4001"))

try:
    from google.antigravity import Agent, LocalAgentConfig
    SDK_INSTALLED = True
    SDK_IMPORT_ERROR = None
except Exception as exc:
    Agent = None
    LocalAgentConfig = None
    SDK_INSTALLED = False
    SDK_IMPORT_ERROR = str(exc)

STATE = {
    "bridgeStatus": "ONLINE",
    "sdkInstalled": SDK_INSTALLED,
    "sdkInitialized": False,
    "authReady": bool(os.environ.get("GEMINI_API_KEY")),
    "connection": "DISCONNECTED" if SDK_INSTALLED else "INTEGRATION_NOT_AVAILABLE",
    "integrationMode": "LOCAL_BRIDGE" if SDK_INSTALLED else "HUMAN_HANDOFF",
    "availability": "UNAVAILABLE",
    "connectionAttempts": 0,
    "lastCommunicationAt": None,
    "lastFailureAt": None,
    "lastFailureReason": SDK_IMPORT_ERROR,
    "activeTaskId": None,
    "lastResponse": None,
}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


async def invoke_agent(prompt: str) -> str:
    if not SDK_INSTALLED:
        raise RuntimeError(f"google-antigravity SDK not installed: {SDK_IMPORT_ERROR}")
    config = LocalAgentConfig(
        system_instructions="You are the HYGIT software repair assistant."
    )
    async with Agent(config) as agent:
        STATE["sdkInitialized"] = True
        response = await agent.chat(prompt)
        return await response.text()


def run_probe(prompt: str = "Reply with: HYGIT ANTIGRAVITY CONNECTION SUCCESSFUL") -> bool:
    STATE["connectionAttempts"] += 1
    try:
        text = asyncio.run(invoke_agent(prompt))
        STATE["connection"] = "CONNECTED"
        STATE["integrationMode"] = "LOCAL_BRIDGE"
        STATE["availability"] = "AVAILABLE"
        STATE["lastCommunicationAt"] = now_iso()
        STATE["lastFailureReason"] = None
        STATE["lastResponse"] = text
        return True
    except Exception as exc:
        STATE["connection"] = "DISCONNECTED" if SDK_INSTALLED else "INTEGRATION_NOT_AVAILABLE"
        STATE["availability"] = "UNAVAILABLE"
        STATE["lastFailureAt"] = now_iso()
        STATE["lastFailureReason"] = str(exc)
        return False


class BridgeHandler(BaseHTTPRequestHandler):
    def _send(self, code: int, payload: dict) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        if self.path == "/health":
            self._send(200, {"status": "ok", "service": "hygit-agent-runtime", "sdkInstalled": SDK_INSTALLED})
            return
        if self.path == "/status":
            self._send(200, dict(STATE))
            return
        self._send(404, {"error": "Not Found"})

    def do_POST(self) -> None:
        length = int(self.headers.get("Content-Length", "0"))
        body = {}
        if length > 0:
            try:
                body = json.loads(self.rfile.read(length).decode("utf-8"))
            except Exception:
                self._send(400, {"error": "Invalid JSON"})
                return

        if self.path in ("/connect", "/test"):
            prompt = body.get("prompt", "Reply with: HYGIT ANTIGRAVITY CONNECTION SUCCESSFUL")
            ok = run_probe(prompt)
            self._send(200 if ok else 503, dict(STATE))
            return

        if self.path == "/disconnect":
            STATE["connection"] = "DISCONNECTED" if SDK_INSTALLED else "INTEGRATION_NOT_AVAILABLE"
            STATE["availability"] = "UNAVAILABLE"
            self._send(200, dict(STATE))
            return

        self._send(404, {"error": "Not Found"})

    def log_message(self, fmt: str, *args) -> None:
        print(f"[hygit-agent-runtime] {fmt % args}")


if __name__ == "__main__":
    server = HTTPServer((HOST, PORT), BridgeHandler)
    print(f"HYGIT Antigravity SDK Runtime listening on http://{HOST}:{PORT}")
    print(f"SDK installed: {SDK_INSTALLED} | GEMINI_API_KEY set: {STATE['authReady']}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down HYGIT Antigravity SDK Runtime.")
        server.server_close()
