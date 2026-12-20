import http from 'node:http';

const HOST = process.env.HYGIT_BRIDGE_HOST || '127.0.0.1';
const PORT = Number(process.env.HYGIT_BRIDGE_PORT || 4001);
const AGENT_URL = process.env.ANTIGRAVITY_AGENT_URL || '';

const state = {
  bridgeStatus: 'ONLINE',
  startedAt: new Date().toISOString(),
  connectionAttempts: 0,
  lastCommunicationAt: null,
  lastFailureAt: null,
  lastFailureReason: null,
  integrationMode: AGENT_URL ? 'LOCAL_BRIDGE' : 'HUMAN_HANDOFF',
  connection: AGENT_URL ? 'DISCONNECTED' : 'INTEGRATION_NOT_AVAILABLE',
  availability: 'UNAVAILABLE',
  agentEndpoint: AGENT_URL || null,
  activeTaskId: null,
};

async function probeAgent() {
  state.connectionAttempts += 1;
  if (!AGENT_URL) {
    state.connection = 'INTEGRATION_NOT_AVAILABLE';
    state.integrationMode = 'HUMAN_HANDOFF';
    state.availability = 'UNAVAILABLE';
    state.lastFailureAt = new Date().toISOString();
    state.lastFailureReason =
      'No supported Antigravity programmatic endpoint configured (ANTIGRAVITY_AGENT_URL is unset and agy/antigravity CLI was not found on PATH).';
    return state;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(`${AGENT_URL.replace(/\/$/, '')}/health`, {
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }
    state.connection = 'CONNECTED';
    state.integrationMode = 'LOCAL_BRIDGE';
    state.availability = 'AVAILABLE';
    state.lastCommunicationAt = new Date().toISOString();
    state.lastFailureReason = null;
  } catch (err) {
    state.connection = 'DISCONNECTED';
    state.availability = 'UNAVAILABLE';
    state.lastFailureAt = new Date().toISOString();
    state.lastFailureReason = err instanceof Error ? err.message : 'Agent probe failed';
  } finally {
    clearTimeout(timer);
  }
  return state;
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const method = req.method || 'GET';

  if (method === 'GET' && url.pathname === '/health') {
    return sendJson(res, 200, {
      status: 'ok',
      service: 'hygit-agent-bridge',
      bridgeStatus: state.bridgeStatus,
      connection: state.connection,
      startedAt: state.startedAt,
    });
  }

  if (method === 'GET' && url.pathname === '/status') {
    return sendJson(res, 200, { ...state });
  }

  if (method === 'POST' && (url.pathname === '/connect' || url.pathname === '/test')) {
    const updated = await probeAgent();
    const ok = updated.connection === 'CONNECTED';
    return sendJson(res, ok ? 200 : 503, { ...updated });
  }

  if (method === 'POST' && url.pathname === '/disconnect') {
    state.connection = AGENT_URL ? 'DISCONNECTED' : 'INTEGRATION_NOT_AVAILABLE';
    state.availability = 'UNAVAILABLE';
    return sendJson(res, 200, { ...state });
  }

  return sendJson(res, 404, { error: 'Not Found' });
});

function shutdown() {
  state.bridgeStatus = 'OFFLINE';
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.listen(PORT, HOST, () => {
  console.log(`HYGIT Agent Bridge listening on http://${HOST}:${PORT}`);
  void probeAgent();
});
