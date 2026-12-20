import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

function loadDotenv() {
  const envPath = path.resolve(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const eq = line.indexOf('=');
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

loadDotenv();

const HOST = process.env.HYGIT_HOST || '127.0.0.1';
const PORT = Number(process.env.HYGIT_PORT || 4000);
const STARTED_AT = Date.now();

const DEFAULT_STORE = {
  projects: [],
  errors: [],
  incidents: [],
  queue: [],
  patches: [],
  verifications: [],
  gitRepositories: [],
  logs: [],
  settings: {
    general: {
      appName: 'HYGIT',
      theme: 'light',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      notificationsEnabled: true,
      notifyOnCritical: true,
      notifyOnPatchReady: true,
    },
    agent: {
      integrationMode: 'LOCAL_BRIDGE',
      bridgeUrl: `http://${HOST}:${PORT}/api/v1`,
      taskTimeoutSeconds: 300,
      queueConcurrency: 1,
      maxRetries: 2,
    },
    projects: {
      defaultMonitoringIntervalSeconds: 60,
      defaultBuildCommand: '',
      defaultTestCommand: '',
    },
    security: {
      localOnlyCommunication: true,
      requireAuth: false,
      allowedRepoDirectories: [],
      auditLoggingEnabled: true,
    },
  },
};

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify(DEFAULT_STORE, null, 2), 'utf8');
  }
}

function loadStore() {
  ensureStore();
  try {
    return JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
  } catch {
    return structuredClone(DEFAULT_STORE);
  }
}

function saveStore(store) {
  ensureStore();
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

function appendLog(store, entry) {
  store.logs.unshift({
    id: `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  store.logs = store.logs.slice(0, 200);
}

const BRIDGE_URL = process.env.HYGIT_BRIDGE_URL || 'http://127.0.0.1:4001';

async function fetchBridgeStatus() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(`${BRIDGE_URL}/status`, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { reachable: true, data: await res.json() };
  } catch (err) {
    return {
      reachable: false,
      error: err instanceof Error ? err.message : 'Bridge unreachable',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function agentStatus() {
  const store = loadStore();
  const bridge = await fetchBridgeStatus();
  if (bridge.reachable && bridge.data) {
    return {
      connection: bridge.data.connection || 'INTEGRATION_NOT_AVAILABLE',
      integrationMode: bridge.data.integrationMode || 'HUMAN_HANDOFF',
      availability: bridge.data.availability || 'UNAVAILABLE',
      activeTaskId: bridge.data.activeTaskId || null,
      activeTaskTitle: null,
      lastCompletedTaskId: null,
      lastCompletedAt: null,
      pendingCount: store.queue.filter((j) => j.state === 'PENDING').length,
      completedCount: store.queue.filter((j) => j.state === 'COMPLETED').length,
      failedCount: store.queue.filter((j) => j.state === 'FAILED').length,
      lastCommunicationAt: bridge.data.lastCommunicationAt || null,
      currentActivity:
        bridge.data.diagnosticSummary ||
        (bridge.data.connection === 'CONNECTED'
          ? 'Live Antigravity SDK session verified'
          : bridge.data.lastFailureReason || 'Agent runtime idle; awaiting connection check'),
      queuePaused: false,
      bridgeEndpoint: BRIDGE_URL,
      message: bridge.data.lastFailureReason || null,
    };
  }
  return {
    connection: 'INTEGRATION_NOT_AVAILABLE',
    integrationMode: 'HUMAN_HANDOFF',
    availability: 'UNAVAILABLE',
    activeTaskId: null,
    activeTaskTitle: null,
    lastCompletedTaskId: null,
    lastCompletedAt: null,
    pendingCount: store.queue.filter((j) => j.state === 'PENDING').length,
    completedCount: store.queue.filter((j) => j.state === 'COMPLETED').length,
    failedCount: store.queue.filter((j) => j.state === 'FAILED').length,
    lastCommunicationAt: null,
    currentActivity: null,
    queuePaused: false,
    bridgeEndpoint: BRIDGE_URL,
    message:
      'Local Agent Bridge process is not running on port 4001. Operating in human-assisted handoff mode.',
  };
}

function mapProjectRow(r) {
  return {
    id: r.id,
    name: r.name,
    repoUrl: r.repo_url || '',
    localPath: r.local_path || '',
    language: r.language || 'TypeScript',
    framework: r.framework || '',
    buildCommand: r.build_command || '',
    testCommand: r.test_command || '',
    health: r.health || 'UNKNOWN',
    lastScanAt: r.last_scan_at || null,
    monitoringEnabled: Boolean(r.monitoring_enabled),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function supabaseConfig() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return { url: url.replace(/\/$/, ''), key };
}

async function fetchSupabaseProjects() {
  const cfg = supabaseConfig();
  if (!cfg) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/projects?select=*&order=created_at.desc`,
      {
        headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
        signal: controller.signal,
      }
    );
    if (!res.ok) return null;
    const rows = await res.json();
    return rows.map(mapProjectRow);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function createSupabaseProject(body) {
  const cfg = supabaseConfig();
  if (!cfg) return null;
  const slug = `${body.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project'}-${Date.now().toString(36)}`;
  const res = await fetch(`${cfg.url}/rest/v1/projects`, {
    method: 'POST',
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      slug,
      name: body.name.trim(),
      repo_url: String(body.repoUrl || ''),
      local_path: String(body.localPath || ''),
      language: String(body.language || 'TypeScript'),
      framework: String(body.framework || ''),
      build_command: String(body.buildCommand || ''),
      test_command: String(body.testCommand || ''),
      monitoring_enabled: Boolean(body.monitoringEnabled),
    }),
  });
  if (!res.ok) return null;
  const rows = await res.json();
  return rows[0] ? mapProjectRow(rows[0]) : null;
}

async function updateSupabaseProject(id, body) {
  const cfg = supabaseConfig();
  if (!cfg) return null;
  const patch = {};
  if (body.name !== undefined) patch.name = body.name;
  if (body.repoUrl !== undefined) patch.repo_url = body.repoUrl;
  if (body.localPath !== undefined) patch.local_path = body.localPath;
  if (body.language !== undefined) patch.language = body.language;
  if (body.framework !== undefined) patch.framework = body.framework;
  if (body.buildCommand !== undefined) patch.build_command = body.buildCommand;
  if (body.testCommand !== undefined) patch.test_command = body.testCommand;
  if (body.monitoringEnabled !== undefined) patch.monitoring_enabled = body.monitoringEnabled;
  if (body.health !== undefined) patch.health = body.health;
  const res = await fetch(`${cfg.url}/rest/v1/projects?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify(patch),
  });
  if (!res.ok) return null;
  const rows = await res.json();
  return rows[0] ? mapProjectRow(rows[0]) : null;
}

async function deleteSupabaseProject(id) {
  const cfg = supabaseConfig();
  if (!cfg) return false;
  const res = await fetch(`${cfg.url}/rest/v1/projects?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
  });
  return res.ok;
}

async function checkSupabaseHealth() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return 'LOCAL_ONLY';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/projects?select=id&limit=1`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
      signal: controller.signal,
    });
    return res.ok ? 'ONLINE' : 'DEGRADED';
  } catch {
    return 'OFFLINE';
  } finally {
    clearTimeout(timer);
  }
}

async function systemHealth() {
  const mem = process.memoryUsage();
  const uptimeSeconds = Math.floor((Date.now() - STARTED_AT) / 1000);
  const load = os.loadavg()[0];
  const cpuCount = os.cpus().length || 1;
  const [bridge, dbStatus] = await Promise.all([fetchBridgeStatus(), checkSupabaseHealth()]);
  return {
    capturedAt: new Date().toISOString(),
    runtime: 'ONLINE',
    httpServer: 'ONLINE',
    agentBridge: bridge.reachable ? 'ONLINE' : 'OFFLINE',
    database: dbStatus === 'LOCAL_ONLY' ? 'ONLINE' : dbStatus,
    monitoring: 'ONLINE',
    elixirAppStatus: 'UNCONFIGURED',
    erlangVmStatus: 'UNCONFIGURED',
    supervisionTreesHealthy: null,
    jobQueueStatus: 'ONLINE',
    memoryUsedMb: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
    cpuPercent: Math.min(100, Math.round((load / cpuCount) * 1000) / 10),
    processCount: null,
    uptimeSeconds,
    errorRatePercent: 0,
  };
}

function setCors(req, res) {
  const origin = req.headers.origin;
  const allowed = [
    'http://127.0.0.1:5173',
    'http://localhost:5173',
    'http://127.0.0.1:4173',
    'http://localhost:4173',
  ];
  if (origin && allowed.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else {
    res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:5173');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  setCors(req, res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const pathname = url.pathname;
  const method = req.method || 'GET';

  try {
    // Health & Status
    if (method === 'GET' && pathname === '/api/v1/health') {
      return sendJson(res, 200, {
        status: 'ok',
        service: 'hygit-api',
        engine: 'node-compat',
        elixirAvailable: false,
        environment: 'local',
        timestamp: new Date().toISOString(),
      });
    }

    if (method === 'GET' && pathname === '/api/v1/status') {
      const store = loadStore();
      const [agent, dbStatus] = await Promise.all([agentStatus(), checkSupabaseHealth()]);
      return sendJson(res, 200, {
        status: 'ok',
        environment: 'local',
        backend: 'online',
        database: dbStatus.toLowerCase(),
        agentBridge: agent.connection.toLowerCase(),
        projectsCount: store.projects.length,
        errorsCount: store.errors.length,
        incidentsCount: store.incidents.length,
        queueCount: store.queue.length,
        timestamp: new Date().toISOString(),
      });
    }

    if (method === 'GET' && pathname === '/api/v1/system/health') {
      return sendJson(res, 200, await systemHealth());
    }

    if (method === 'GET' && pathname === '/api/v1/metrics/error-trend') {
      return sendJson(res, 200, []);
    }

    // Projects
    if (method === 'GET' && pathname === '/api/v1/projects') {
      const remoteProjects = await fetchSupabaseProjects();
      if (remoteProjects) {
        const store = loadStore();
        store.projects = remoteProjects;
        saveStore(store);
        return sendJson(res, 200, remoteProjects);
      }
      return sendJson(res, 200, loadStore().projects);
    }

    if (method === 'POST' && pathname === '/api/v1/projects') {
      const body = await readBody(req);
      if (!body.name || typeof body.name !== 'string' || !body.name.trim()) {
        return sendJson(res, 400, { error: 'Project name is required' });
      }
      const remoteCreated = await createSupabaseProject(body);
      const store = loadStore();
      const now = new Date().toISOString();
      const project = remoteCreated || {
        id: `proj-${Date.now().toString(36)}`,
        name: body.name.trim(),
        repoUrl: String(body.repoUrl || ''),
        localPath: String(body.localPath || ''),
        language: String(body.language || 'TypeScript'),
        framework: String(body.framework || ''),
        buildCommand: String(body.buildCommand || ''),
        testCommand: String(body.testCommand || ''),
        health: 'UNKNOWN',
        lastScanAt: null,
        monitoringEnabled: Boolean(body.monitoringEnabled),
        createdAt: now,
        updatedAt: now,
      };
      store.projects.unshift(project);
      appendLog(store, {
        actor: 'operator',
        projectId: project.id,
        projectName: project.name,
        eventType: 'PROJECT_UPDATED',
        details: `Registered project "${project.name}".`,
        severity: 'INFO',
      });
      saveStore(store);
      return sendJson(res, 201, project);
    }

    const projectMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)$/);
    if (projectMatch && method === 'PATCH') {
      const id = decodeURIComponent(projectMatch[1]);
      const body = await readBody(req);
      const remoteUpdated = await updateSupabaseProject(id, body);
      const store = loadStore();
      const idx = store.projects.findIndex((p) => p.id === id);
      if (idx === -1 && !remoteUpdated) {
        return sendJson(res, 404, { error: 'Project not found' });
      }
      const updated = remoteUpdated || {
        ...store.projects[idx],
        ...body,
        id,
        updatedAt: new Date().toISOString(),
      };
      if (idx !== -1) store.projects[idx] = updated;
      else store.projects.unshift(updated);
      appendLog(store, {
        actor: 'operator',
        projectId: id,
        projectName: updated.name,
        eventType: 'PROJECT_UPDATED',
        details: `Updated project "${updated.name}".`,
        severity: 'INFO',
      });
      saveStore(store);
      return sendJson(res, 200, updated);
    }

    if (projectMatch && method === 'DELETE') {
      const id = decodeURIComponent(projectMatch[1]);
      await deleteSupabaseProject(id);
      const store = loadStore();
      const target = store.projects.find((p) => p.id === id);
      if (target) {
        store.projects = store.projects.filter((p) => p.id !== id);
        appendLog(store, {
          actor: 'operator',
          projectId: id,
          projectName: target.name,
          eventType: 'PROJECT_UPDATED',
          details: `Removed project "${target.name}".`,
          severity: 'INFO',
        });
        saveStore(store);
      }
      res.statusCode = 204;
      res.end();
      return;
    }

    const scanMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)\/scan$/);
    if (scanMatch && method === 'POST') {
      const id = decodeURIComponent(scanMatch[1]);
      const store = loadStore();
      const target = store.projects.find((p) => p.id === id);
      if (!target) return sendJson(res, 404, { error: 'Project not found' });
      target.lastScanAt = new Date().toISOString();
      target.updatedAt = target.lastScanAt;
      appendLog(store, {
        actor: 'operator',
        projectId: id,
        projectName: target.name,
        eventType: 'SYSTEM',
        details: `Scan recorded for "${target.name}".`,
        severity: 'INFO',
      });
      saveStore(store);
      return sendJson(res, 202, { accepted: true, projectId: id });
    }

    // Errors & Incidents
    if (method === 'GET' && pathname === '/api/v1/errors') {
      return sendJson(res, 200, loadStore().errors);
    }

    if (method === 'GET' && pathname === '/api/v1/incidents') {
      return sendJson(res, 200, loadStore().incidents);
    }

    // Agent Bridge
    if (method === 'GET' && pathname === '/api/v1/agent/status') {
      return sendJson(res, 200, await agentStatus());
    }

    if (method === 'POST' && pathname === '/api/v1/agent/connect') {
      try {
        const resBridge = await fetch(`${BRIDGE_URL}/connect`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        const data = await resBridge.json();
        const current = await agentStatus();
        return sendJson(res, resBridge.ok ? 200 : 503, {
          error: resBridge.ok ? undefined : data.connection || current.connection,
          message: data.lastFailureReason || current.message,
          status: current,
        });
      } catch (err) {
        const current = await agentStatus();
        return sendJson(res, 503, {
          error: 'BRIDGE_UNREACHABLE',
          message: err instanceof Error ? err.message : 'Unable to reach Python Agent Runtime',
          status: current,
        });
      }
    }

    if (method === 'POST' && pathname === '/api/v1/agent/disconnect') {
      try {
        await fetch(`${BRIDGE_URL}/disconnect`, { method: 'POST' });
      } catch {
        // Ignore if bridge is already stopped
      }
      return sendJson(res, 200, await agentStatus());
    }

    // Repair Queue
    if (method === 'GET' && (pathname === '/api/v1/repairs' || pathname === '/api/v1/repairs/queue')) {
      return sendJson(res, 200, loadStore().queue);
    }

    if (method === 'POST' && (pathname === '/api/v1/repairs' || pathname === '/api/v1/repairs/queue')) {
      const body = await readBody(req);
      if (!body.incidentId || !body.description) {
        return sendJson(res, 400, { error: 'incidentId and description are required' });
      }
      const store = loadStore();
      const project = store.projects.find((p) => p.id === body.projectId);
      const now = new Date().toISOString();
      const job = {
        id: `job-${Date.now().toString(36)}`,
        incidentId: String(body.incidentId),
        projectId: String(body.projectId || 'unassigned'),
        projectName: project?.name || String(body.projectId || 'Unassigned'),
        description: String(body.description),
        priority: body.priority || 'NORMAL',
        assignedAgent: 'Antigravity (Awaiting Bridge)',
        createdAt: now,
        updatedAt: now,
        state: 'PENDING',
        errorMessage: null,
        attempts: 0,
      };
      store.queue.unshift(job);
      appendLog(store, {
        actor: 'operator',
        projectId: job.projectId,
        projectName: job.projectName,
        eventType: 'REPAIR_SUBMITTED',
        details: `Created repair job ${job.id} for incident ${job.incidentId}.`,
        severity: 'INFO',
      });
      saveStore(store);

      // Dispatch asynchronously to Python Antigravity SDK Runtime without blocking HTTP response
      void dispatchRepairJob(job.id);
      return sendJson(res, 201, job);
    }

    const cancelMatch = pathname.match(/^\/api\/v1\/repairs\/queue\/([^/]+)\/cancel$/);
    if (cancelMatch && method === 'POST') {
      const id = decodeURIComponent(cancelMatch[1]);
      const store = loadStore();
      const job = store.queue.find((j) => j.id === id);
      if (!job) return sendJson(res, 404, { error: 'Job not found' });
      job.state = 'CANCELLED';
      job.updatedAt = new Date().toISOString();
      saveStore(store);
      return sendJson(res, 200, job);
    }

    // Code Changes, Verification, Git, Logs, Settings
    if (method === 'GET' && pathname === '/api/v1/patches') {
      return sendJson(res, 200, loadStore().patches);
    }

    const patchDecisionMatch = pathname.match(
      /^\/api\/v1\/patches\/([^/]+)\/(accept|reject|revise)$/
    );
    if (patchDecisionMatch && method === 'POST') {
      const id = decodeURIComponent(patchDecisionMatch[1]);
      const decision = patchDecisionMatch[2];
      const store = loadStore();
      const patch = store.patches.find((p) => p.id === id);
      if (!patch) return sendJson(res, 404, { error: 'Patch not found' });
      patch.status =
        decision === 'accept'
          ? 'ACCEPTED'
          : decision === 'reject'
            ? 'REJECTED'
            : 'REVISION_REQUESTED';
      appendLog(store, {
        actor: 'operator',
        projectId: patch.projectId,
        projectName: patch.projectName,
        eventType: decision === 'reject' ? 'PATCH_REJECTED' : 'PATCH_APPROVED',
        details: `Patch ${patch.id} marked ${patch.status}.`,
        severity: 'INFO',
      });
      saveStore(store);
      return sendJson(res, 200, patch);
    }

    if (method === 'GET' && pathname === '/api/v1/verifications') {
      return sendJson(res, 200, loadStore().verifications);
    }

    if (method === 'GET' && pathname === '/api/v1/git/repositories') {
      return sendJson(res, 200, loadStore().gitRepositories);
    }

    if (method === 'GET' && pathname === '/api/v1/logs') {
      return sendJson(res, 200, loadStore().logs);
    }

    if (method === 'GET' && pathname === '/api/v1/settings') {
      return sendJson(res, 200, loadStore().settings);
    }

    if (method === 'PUT' && pathname === '/api/v1/settings') {
      const body = await readBody(req);
      const store = loadStore();
      store.settings = { ...store.settings, ...body };
      appendLog(store, {
        actor: 'operator',
        projectId: null,
        projectName: null,
        eventType: 'SYSTEM',
        details: 'Updated HYGIT settings.',
        severity: 'INFO',
      });
      saveStore(store);
      return sendJson(res, 200, store.settings);
    }

    return sendJson(res, 404, { error: 'Not Found', path: pathname });
  } catch (err) {
    return sendJson(res, 400, {
      error: err instanceof Error ? err.message : 'Bad Request',
    });
  }
});

async function dispatchRepairJob(jobId) {
  const store = loadStore();
  const job = store.queue.find((j) => j.id === jobId);
  if (!job || job.state === 'CANCELLED') return;

  const project = store.projects.find((p) => p.id === job.projectId);
  job.state = 'RUNNING';
  job.attempts += 1;
  job.assignedAgent = 'google.antigravity.Agent';
  job.updatedAt = new Date().toISOString();
  saveStore(store);

  let worktreePath = null;
  let workspaces = [];
  if (project?.localPath && fs.existsSync(path.join(project.localPath, '.git'))) {
    const wtRoot = path.join(os.tmpdir(), 'hygit-worktrees');
    fs.mkdirSync(wtRoot, { recursive: true });
    worktreePath = path.join(wtRoot, jobId);
    try {
      await execFileAsync(
        'git',
        ['worktree', 'add', '-b', `hygit-repair/${jobId}`, worktreePath],
        { cwd: project.localPath }
      );
      workspaces = [worktreePath];
    } catch {
      worktreePath = null;
    }
  }

  try {
    const prompt = [
      `Incident: ${job.incidentId}`,
      `Project: ${job.projectName}`,
      `Task: ${job.description}`,
      worktreePath
        ? `Isolated Git worktree: ${worktreePath}`
        : 'No local Git worktree path configured; analyze and propose a solution.',
    ].join('\n');

    const res = await fetch(`${BRIDGE_URL}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId, prompt, workspaces }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || `Bridge returned HTTP ${res.status}`);
    }

    const updated = loadStore();
    const target = updated.queue.find((j) => j.id === jobId);
    if (target) {
      target.state = 'COMPLETED';
      target.updatedAt = new Date().toISOString();
      target.errorMessage = null;
    }

    if (worktreePath) {
      const { stdout: diffText } = await execFileAsync('git', ['diff'], {
        cwd: worktreePath,
      });
      if (diffText.trim()) {
        const addedLines = diffText
          .split('\n')
          .filter((l) => l.startsWith('+') && !l.startsWith('+++')).length;
        const removedLines = diffText
          .split('\n')
          .filter((l) => l.startsWith('-') && !l.startsWith('---')).length;
        updated.patches.unshift({
          id: `patch-${Date.now().toString(36)}`,
          incidentId: job.incidentId,
          projectId: job.projectId,
          projectName: job.projectName,
          status: 'PENDING_REVIEW',
          explanation: String(data.response || 'Proposed by Antigravity SDK.'),
          createdAt: new Date().toISOString(),
          addedLines,
          removedLines,
          files: [
            {
              path: worktreePath,
              originalCode: '',
              proposedCode: '',
              diff: diffText,
              addedLines,
              removedLines,
            },
          ],
        });
      }
    }

    appendLog(updated, {
      actor: 'antigravity-agent',
      projectId: job.projectId,
      projectName: job.projectName,
      eventType: 'AGENT_RESPONSE',
      details: `Job ${jobId} completed: ${String(data.response || '').slice(0, 140)}`,
      severity: 'INFO',
    });
    saveStore(updated);
  } catch (err) {
    const updated = loadStore();
    const target = updated.queue.find((j) => j.id === jobId);
    if (target) {
      target.state = 'FAILED';
      target.errorMessage = err instanceof Error ? err.message : 'Agent execution failed';
      target.updatedAt = new Date().toISOString();
    }
    appendLog(updated, {
      actor: 'antigravity-agent',
      projectId: job.projectId,
      projectName: job.projectName,
      eventType: 'AGENT_RESPONSE',
      details: `Job ${jobId} failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      severity: 'HIGH',
    });
    saveStore(updated);
  }
}

ensureStore();
server.listen(PORT, HOST, () => {
  console.log(`HYGIT API server listening on http://${HOST}:${PORT}/api/v1`);
});
