"""
HYGIT Local Antigravity SDK Runtime Sidecar
Uses google.antigravity (Agent, LocalAgentConfig) on http://127.0.0.1:4001.
Never hardcode API keys; reads GEMINI_API_KEY / GOOGLE_API_KEY from .env or env.
"""

import asyncio
import json
import os
import threading
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


def load_dotenv(override: bool = False) -> None:
    env_path = Path(__file__).resolve().parent.parent / ".env"
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        cleaned = value.strip().strip('"').strip("'")
        if override:
            os.environ[key.strip()] = cleaned
        else:
            os.environ.setdefault(key.strip(), cleaned)


load_dotenv()

HOST = os.environ.get("HYGIT_BRIDGE_HOST", "127.0.0.1")
PORT = int(os.environ.get("HYGIT_BRIDGE_PORT", "4001"))
AGENT_MODEL = os.environ.get("HYGIT_GEMINI_MODEL", "gemini-2.5-flash")

try:
    from google.antigravity import Agent, LocalAgentConfig
    SDK_INSTALLED = True
    SDK_IMPORT_ERROR = None
except Exception as exc:
    Agent = None
    LocalAgentConfig = None
    SDK_INSTALLED = False
    SDK_IMPORT_ERROR = str(exc)


def get_api_key() -> str | None:
    load_dotenv(override=True)
    for var in (
        "GOOGLE_GENAI_USE_VERTEXAI",
        "GOOGLE_GENAI_USE_ENTERPRISE",
        "GOOGLE_CLOUD_PROJECT",
        "GOOGLE_CLOUD_LOCATION",
    ):
        os.environ.pop(var, None)
    return os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or None


def classify_error(err_text: str) -> tuple[str, str]:
    lower = err_text.lower()
    if "api_key_invalid" in lower or "api key not valid" in lower:
        return (
            "AUTHENTICATION_ERROR",
            "Gemini Developer API rejected GEMINI_API_KEY (create a free AIza... key at https://aistudio.google.com/apikey and save it in .env).",
        )
    if "permission_denied" in lower:
        return (
            "AUTHENTICATION_ERROR",
            "Google API authentication rejected (PERMISSION_DENIED).",
        )
    return ("CONNECTION_ERROR", err_text[:280])


def initial_connection() -> str:
    if not SDK_INSTALLED:
        return "SDK_MISSING"
    if not get_api_key():
        return "NOT_CONFIGURED"
    return "DISCONNECTED"


STATE = {
    "bridgeStatus": "ONLINE",
    "sdkInstalled": SDK_INSTALLED,
    "sdkInitialized": False,
    "authReady": bool(get_api_key()),
    "connection": initial_connection(),
    "integrationMode": "LOCAL_BRIDGE" if SDK_INSTALLED else "HUMAN_HANDOFF",
    "availability": "UNAVAILABLE",
    "connectionAttempts": 0,
    "lastCommunicationAt": None,
    "lastFailureAt": None,
    "lastFailureReason": SDK_IMPORT_ERROR,
    "diagnosticSummary": (
        "SDK missing: install google-antigravity in Python >= 3.10"
        if not SDK_INSTALLED
        else ("API key missing in .env" if not get_api_key() else "SDK ready; click Connect Agent to verify handshake")
    ),
    "activeTaskId": None,
    "lastResponse": None,
}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def redact_secrets(text: str) -> str:
    key = get_api_key()
    if key and key in text:
        text = text.replace(key, "[REDACTED_API_KEY]")
    return text


async def invoke_agent(
    prompt: str,
    workspaces: list[str] | None = None,
    timeout_seconds: int = 180,
) -> str:
    if not SDK_INSTALLED:
        raise RuntimeError(f"google-antigravity SDK not installed: {SDK_IMPORT_ERROR}")
    api_key = get_api_key()
    STATE["authReady"] = bool(api_key)
    if not api_key:
        raise RuntimeError("No API key configured in .env (GEMINI_API_KEY).")

    os.environ["GEMINI_API_KEY"] = api_key
    config = LocalAgentConfig(
        model=AGENT_MODEL,
        system_instructions=(
            "You are the HYGIT autonomous software repair engineer. "
            "Investigate defects carefully inside the assigned worktree, make minimal safe fixes, "
            "never execute destructive shell commands, and never merge or deploy changes."
        ),
        api_key=api_key,
        workspaces=workspaces or None,
    )

    async def _run() -> str:
        async with Agent(config) as agent:
            STATE["sdkInitialized"] = True
            response = await agent.chat(prompt)
            return await response.text()

    return await asyncio.wait_for(_run(), timeout=max(15, int(timeout_seconds)))


def run_probe(prompt: str = "Reply with: HYGIT ANTIGRAVITY CONNECTION SUCCESSFUL") -> bool:
    STATE["connectionAttempts"] += 1
    if not SDK_INSTALLED:
        STATE["connection"] = "SDK_MISSING"
        STATE["diagnosticSummary"] = "google-antigravity Python SDK is not installed."
        return False
    if not get_api_key():
        STATE["connection"] = "NOT_CONFIGURED"
        STATE["authReady"] = False
        STATE["diagnosticSummary"] = "GEMINI_API_KEY is not configured in .env."
        return False

    STATE["connection"] = "CONNECTING"
    STATE["diagnosticSummary"] = "Running live Antigravity SDK handshake..."
    try:
        text = asyncio.run(invoke_agent(prompt))
        STATE["connection"] = "CONNECTED"
        STATE["integrationMode"] = "LOCAL_BRIDGE"
        STATE["availability"] = "AVAILABLE"
        STATE["lastCommunicationAt"] = now_iso()
        STATE["lastFailureReason"] = None
        STATE["diagnosticSummary"] = "Live Antigravity SDK session verified"
        STATE["lastResponse"] = text
        return True
    except Exception as exc:
        err_str = str(exc)
        status, summary = classify_error(err_str)
        STATE["connection"] = status
        STATE["availability"] = "UNAVAILABLE"
        STATE["lastFailureAt"] = now_iso()
        STATE["lastFailureReason"] = err_str
        STATE["diagnosticSummary"] = summary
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
            STATE["authReady"] = bool(get_api_key())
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

        if self.path == "/run":
            job_id = body.get("jobId")
            prompt = body.get("prompt", "")
            workspaces = body.get("workspaces") or None
            timeout_seconds = int(body.get("timeoutSeconds") or 180)
            if not prompt:
                self._send(400, {"error": "prompt is required"})
                return
            STATE["activeTaskId"] = job_id
            STATE["connection"] = "BUSY"
            STATE["availability"] = "BUSY"
            STATE["diagnosticSummary"] = f"Executing repair job {job_id}"
            try:
                text = asyncio.run(
                    invoke_agent(
                        prompt,
                        workspaces=workspaces,
                        timeout_seconds=timeout_seconds,
                    )
                )
                STATE["connection"] = "CONNECTED"
                STATE["availability"] = "AVAILABLE"
                STATE["lastCommunicationAt"] = now_iso()
                STATE["lastFailureReason"] = None
                STATE["diagnosticSummary"] = f"Completed job {job_id}"
                STATE["lastResponse"] = text
                self._send(200, {"ok": True, "jobId": job_id, "response": text})
            except Exception as exc:
                err_str = redact_secrets(str(exc) or exc.__class__.__name__)
                status, summary = classify_error(err_str)
                STATE["connection"] = status
                STATE["availability"] = "UNAVAILABLE"
                STATE["lastFailureAt"] = now_iso()
                STATE["lastFailureReason"] = err_str
                STATE["diagnosticSummary"] = summary
                self._send(500, {"ok": False, "jobId": job_id, "error": err_str})
            finally:
                STATE["activeTaskId"] = None
            return

        if self.path == "/cancel":
            STATE["activeTaskId"] = None
            STATE["connection"] = "CONNECTED" if STATE["sdkInitialized"] else initial_connection()
            STATE["availability"] = "AVAILABLE" if STATE["sdkInitialized"] else "UNAVAILABLE"
            STATE["diagnosticSummary"] = "Active task cancelled by operator"
            self._send(200, dict(STATE))
            return

        if self.path == "/disconnect":
            STATE["connection"] = initial_connection()
            STATE["availability"] = "UNAVAILABLE"
            STATE["diagnosticSummary"] = "Disconnected by operator"
            self._send(200, dict(STATE))
            return

        self._send(404, {"error": "Not Found"})

    def log_message(self, fmt: str, *args) -> None:
        print(f"[hygit-agent-runtime] {fmt % args}")


if __name__ == "__main__":
    server = ThreadingHTTPServer((HOST, PORT), BridgeHandler)
    print(f"HYGIT Antigravity SDK Runtime listening on http://{HOST}:{PORT}")
    print(f"SDK installed: {SDK_INSTALLED} | GEMINI_API_KEY set: {STATE['authReady']} | Model: {AGENT_MODEL}")
    if SDK_INSTALLED and get_api_key():
        threading.Thread(target=run_probe, daemon=True).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down HYGIT Antigravity SDK Runtime.")
        server.server_close()
