import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { runProjectScan } from './scanner.mjs';

const execFileAsync = promisify(execFile);
const activeScans = new Set();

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
  scans: [],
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
      autoRepairEnabled: true,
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
  if (body.lastScanAt !== undefined) patch.last_scan_at = body.lastScanAt;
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
  await fetch(
    `${cfg.url}/rest/v1/activity_logs?project_id=eq.${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
    }
  ).catch(() => {});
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
      const store = loadStore();
      const byDay = new Map();
      for (const err of store.errors || []) {
        const day = (err.lastDetectedAt || err.firstDetectedAt || '').slice(0, 10);
        if (!day) continue;
        const cur = byDay.get(day) || { date: day, detected: 0, resolved: 0 };
        cur.detected += err.occurrenceCount || 1;
        byDay.set(day, cur);
      }
      for (const inc of store.incidents || []) {
        const day = (inc.detectedAt || '').slice(0, 10);
        if (!day) continue;
        const cur = byDay.get(day) || { date: day, detected: 0, resolved: 0 };
        if (['VERIFIED', 'APPROVED'].includes(inc.status)) {
          cur.resolved += 1;
        }
        byDay.set(day, cur);
      }
      return sendJson(
        res,
        200,
        Array.from(byDay.values()).sort((a, b) => a.date.localeCompare(b.date))
      );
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

      // Clean up any isolated Git worktrees created for this project's repair jobs
      const projectJobs = (store.queue || []).filter((j) => j.projectId === id);
      for (const job of projectJobs) {
        const wtPath = path.join(os.tmpdir(), 'hygit-worktrees', job.id);
        if (target?.localPath && fs.existsSync(target.localPath)) {
          await execFileAsync(
            'git',
            ['worktree', 'remove', '--force', wtPath],
            { cwd: target.localPath }
          ).catch(() => {});
        }
        fs.rmSync(wtPath, { recursive: true, force: true });
      }

      store.projects = (store.projects || []).filter((p) => p.id !== id);
      store.scans = (store.scans || []).filter((s) => s.projectId !== id);
      store.errors = (store.errors || []).filter((e) => e.projectId !== id);
      store.incidents = (store.incidents || []).filter((i) => i.projectId !== id);
      store.queue = (store.queue || []).filter((j) => j.projectId !== id);
      store.patches = (store.patches || []).filter((p) => p.projectId !== id);
      store.verifications = (store.verifications || []).filter((v) => v.projectId !== id);
      store.gitRepositories = (store.gitRepositories || []).filter((g) => g.projectId !== id);
      store.logs = (store.logs || []).filter((l) => l.projectId !== id);
      saveStore(store);

      res.statusCode = 204;
      res.end();
      return;
    }

    if (method === 'GET' && pathname === '/api/v1/scans') {
      const store = loadStore();
      return sendJson(res, 200, store.scans || []);
    }

    const scanMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)\/scan$/);
    if (scanMatch && method === 'POST') {
      const id = decodeURIComponent(scanMatch[1]);
      if (activeScans.has(id)) {
        return sendJson(res, 409, {
          error: 'Scan already in progress for this project.',
        });
      }

      const remoteProjects = await fetchSupabaseProjects();
      const store = loadStore();
      if (remoteProjects) {
        store.projects = remoteProjects;
      }
      const target = store.projects.find((p) => p.id === id);
      if (!target) {
        return sendJson(res, 404, { error: `Project "${id}" not found.` });
      }

      activeScans.add(id);
      try {
        const result = await runProjectScan(target);
        const now = result.scan.completedAt;

        const remoteUpdated = await updateSupabaseProject(id, {
          health: result.updatedHealth,
          lastScanAt: now,
        });

        target.health = result.updatedHealth;
        target.lastScanAt = now;
        target.updatedAt = now;

        const latestStore = loadStore();
        latestStore.projects = latestStore.projects.map((p) =>
          p.id === id ? remoteUpdated || target : p
        );
        latestStore.scans = [result.scan, ...(latestStore.scans || [])].slice(0, 50);
        latestStore.errors = [
          ...result.detectedErrors,
          ...(latestStore.errors || []).filter((e) => e.projectId !== id),
        ];
        latestStore.incidents = [
          ...result.newIncidents,
          ...(latestStore.incidents || []),
        ].slice(0, 100);
        latestStore.verifications = [
          result.verificationRun,
          ...(latestStore.verifications || []),
        ].slice(0, 50);

        appendLog(latestStore, {
          actor: 'hygit-scanner',
          projectId: id,
          projectName: target.name,
          eventType: result.detectedErrors.length > 0 ? 'ERROR_DETECTED' : 'SYSTEM',
          details: `Scan ${result.scan.id} completed for "${target.name}": ${result.detectedErrors.length} error(s) found, health=${result.updatedHealth}.`,
          severity: result.detectedErrors.length > 0 ? 'HIGH' : 'INFO',
        });

        const autoRepairJobs = [];
        const autoEnabled = latestStore.settings?.agent?.autoRepairEnabled !== false;
        if (autoEnabled && result.newIncidents.length > 0) {
          const priorityRank = { CRITICAL: 0, HIGH: 1, NORMAL: 2, LOW: 3 };
          const sorted = [...result.newIncidents].sort(
            (a, b) => (priorityRank[a.severity] ?? 2) - (priorityRank[b.severity] ?? 2)
          );
          for (const inc of sorted) {
            const alreadyQueued = (latestStore.queue || []).some(
              (j) =>
                j.incidentId === inc.id &&
                ['PENDING', 'RUNNING'].includes(j.state)
            );
            if (alreadyQueued) continue;

            const jobNow = new Date().toISOString();
            const job = {
              id: `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
              incidentId: inc.id,
              projectId: id,
              projectName: target.name,
              description: `${inc.summary}: ${inc.rootCauseHypothesis || ''}`.trim(),
              priority:
                inc.severity === 'CRITICAL'
                  ? 'CRITICAL'
                  : inc.severity === 'HIGH'
                    ? 'HIGH'
                    : 'NORMAL',
              assignedAgent: 'google.antigravity.Agent',
              createdAt: jobNow,
              updatedAt: jobNow,
              state: 'PENDING',
              errorMessage: null,
              attempts: 0,
            };
            latestStore.queue.unshift(job);
            inc.status = 'REPAIR_REQUESTED';
            inc.timeline.push({
              id: `tl-${Date.now().toString(36)}-req`,
              state: 'REPAIR_REQUESTED',
              timestamp: jobNow,
              actor: 'hygit-auto-repair',
              note: `Auto-repair queued job ${job.id} (${job.priority}).`,
            });
            appendLog(latestStore, {
              actor: 'hygit-auto-repair',
              projectId: id,
              projectName: target.name,
              eventType: 'REPAIR_SUBMITTED',
              details: `Auto-repair queued job ${job.id} for incident ${inc.id}.`,
              severity: 'INFO',
            });
            autoRepairJobs.push(job);
          }
        }

        saveStore(latestStore);

        if (autoRepairJobs.length > 0) {
          void processAutoRepairQueue();
        }

        return sendJson(res, 200, {
          accepted: true,
          projectId: id,
          scan: result.scan,
          project: remoteUpdated || target,
          errors: result.detectedErrors,
          incidents: result.newIncidents,
          verification: result.verificationRun,
          autoRepairJobs,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Project scan failed.';
        const status = err && typeof err === 'object' && 'statusCode' in err ? err.statusCode : 500;
        const latestStore = loadStore();
        appendLog(latestStore, {
          actor: 'hygit-scanner',
          projectId: id,
          projectName: target.name,
          eventType: 'SYSTEM',
          details: `Scan failed for "${target.name}": ${msg}`,
          severity: 'MEDIUM',
        });
        saveStore(latestStore);
        return sendJson(res, status, { error: msg, message: msg });
      } finally {
        activeScans.delete(id);
      }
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

      const linkedIncident = (store.incidents || []).find(
        (i) => i.id === patch.incidentId
      );
      if (linkedIncident) {
        const nextState =
          decision === 'accept'
            ? 'APPROVED'
            : decision === 'reject'
              ? 'REJECTED'
              : 'REPAIR_REQUESTED';
        linkedIncident.status = nextState;
        linkedIncident.timeline.push({
          id: `tl-${Date.now().toString(36)}`,
          state: nextState,
          timestamp: new Date().toISOString(),
          actor: 'operator',
          note: `Operator marked patch ${patch.id} ${patch.status}.`,
        });
      }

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

function pushIncidentTimeline(store, incidentId, state, actor, note) {
  const inc = (store.incidents || []).find((i) => i.id === incidentId);
  if (!inc) return null;
  inc.status = state;
  inc.timeline.push({
    id: `tl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    state,
    timestamp: new Date().toISOString(),
    actor,
    note,
  });
  return inc;
}

function parsePerFileDiffs(diffText) {
  const chunks = diffText.split(/^diff --git /m).filter(Boolean);
  return chunks.map((chunk) => {
    const firstLine = chunk.split('\n')[0] || '';
    const match = firstLine.match(/a\/(.+?)\s+b\/(.+)/);
    const filePath = match ? match[2] : firstLine.trim() || 'unknown';
    const fullDiff = `diff --git ${chunk}`;
    const lines = fullDiff.split('\n');
    const addedLines = lines.filter((l) => l.startsWith('+') && !l.startsWith('+++')).length;
    const removedLines = lines.filter((l) => l.startsWith('-') && !l.startsWith('---')).length;
    return {
      path: filePath,
      originalCode: '',
      proposedCode: '',
      diff: fullDiff,
      addedLines,
      removedLines,
    };
  });
}

let queueWorkerRunning = false;

async function processAutoRepairQueue() {
  if (queueWorkerRunning) return;
  queueWorkerRunning = true;
  try {
    const priorityRank = { CRITICAL: 0, HIGH: 1, NORMAL: 2, LOW: 3 };
    while (true) {
      const store = loadStore();
      const pending = (store.queue || [])
        .filter((j) => j.state === 'PENDING')
        .sort((a, b) => (priorityRank[a.priority] ?? 2) - (priorityRank[b.priority] ?? 2));
      if (pending.length === 0) break;
      await dispatchRepairJob(pending[0].id);
    }
  } finally {
    queueWorkerRunning = false;
  }
}

async function dispatchRepairJob(jobId) {
  const store = loadStore();
  const job = store.queue.find((j) => j.id === jobId);
  if (!job || job.state === 'CANCELLED') return;

  const project = store.projects.find((p) => p.id === job.projectId);
  const timeoutSeconds = store.settings?.agent?.taskTimeoutSeconds || 180;
  const maxRetries = store.settings?.agent?.maxRetries ?? 2;

  job.state = 'RUNNING';
  job.attempts += 1;
  job.assignedAgent = 'google.antigravity.Agent';
  job.updatedAt = new Date().toISOString();
  pushIncidentTimeline(
    store,
    job.incidentId,
    'REPAIRING',
    'hygit-auto-repair',
    `Dispatching attempt ${job.attempts} to Antigravity SDK.`
  );
  saveStore(store);

  let worktreePath = null;
  let originalBranch = null;
  let originalCommit = null;
  const repairBranch = `hygit-repair/${jobId}`;
  let workspaces = [];

  if (project?.localPath && fs.existsSync(path.join(project.localPath, '.git'))) {
    const wtRoot = path.join(os.tmpdir(), 'hygit-worktrees');
    fs.mkdirSync(wtRoot, { recursive: true });
    worktreePath = path.join(wtRoot, jobId);
    try {
      const { stdout: branchOut } = await execFileAsync(
        'git',
        ['rev-parse', '--abbrev-ref', 'HEAD'],
        { cwd: project.localPath }
      );
      originalBranch = branchOut.trim();
      const { stdout: commitOut } = await execFileAsync(
        'git',
        ['rev-parse', 'HEAD'],
        { cwd: project.localPath }
      );
      originalCommit = commitOut.trim();

      if (fs.existsSync(worktreePath)) {
        await execFileAsync('git', ['worktree', 'remove', '--force', worktreePath], {
          cwd: project.localPath,
        }).catch(() => {});
      }
      await execFileAsync(
        'git',
        ['worktree', 'add', '-B', repairBranch, worktreePath],
        { cwd: project.localPath }
      );

      // Expose existing node_modules read-only via symlink if present in original repo
      const origModules = path.join(project.localPath, 'node_modules');
      const wtModules = path.join(worktreePath, 'node_modules');
      if (fs.existsSync(origModules) && !fs.existsSync(wtModules)) {
        fs.symlinkSync(origModules, wtModules, 'dir');
      }

      workspaces = [worktreePath];
    } catch {
      worktreePath = null;
    }
  }

  try {
    const incident = (loadStore().incidents || []).find((i) => i.id === job.incidentId);
    const relatedErrors = (loadStore().errors || []).filter(
      (e) => e.projectId === job.projectId
    );
    const errorContext = relatedErrors
      .map(
        (e) =>
          `- [${e.severity}] (${e.type}) ${e.message}${e.filePath ? ` in ${e.filePath}` : ''}${e.line ? `:${e.line}` : ''}${e.stackTrace ? `\n  Stack/Output:\n${e.stackTrace.slice(0, 1200)}` : ''}`
      )
      .join('\n');

    const prompt = [
      `You are repairing project "${job.projectName}" inside an isolated Git worktree.`,
      `Worktree directory (edit ONLY files inside this directory): ${worktreePath || project?.localPath || 'not configured'}`,
      `Build command: ${project?.buildCommand || 'not configured'}`,
      `Test command: ${project?.testCommand || 'not configured'}`,
      `Incident (${job.incidentId}): ${job.description}`,
      incident?.rootCauseHypothesis ? `Root-cause hypothesis: ${incident.rootCauseHypothesis}` : '',
      errorContext ? `Detected errors:\n${errorContext}` : '',
      'Instructions: Inspect the files in the worktree, fix the root cause cleanly with minimal edits, do NOT run destructive commands, and do NOT run git push.',
    ]
      .filter(Boolean)
      .join('\n\n');

    const res = await fetch(`${BRIDGE_URL}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId, prompt, workspaces, timeoutSeconds }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || `Bridge returned HTTP ${res.status}`);
    }

    let diffText = '';
    let parsedFiles = [];
    if (worktreePath) {
      // Stage intent-to-add for any new untracked files (excluding node_modules symlink) so git diff captures them
      await execFileAsync(
        'git',
        ['add', '-N', '--', '.', ':!node_modules'],
        { cwd: worktreePath }
      ).catch(() => {});
      const { stdout } = await execFileAsync(
        'git',
        ['diff', '--', '.', ':!node_modules'],
        { cwd: worktreePath }
      );
      diffText = stdout;
      parsedFiles = diffText.trim() ? parsePerFileDiffs(diffText) : [];
    }

    const updated = loadStore();
    let createdPatch = null;
    if (parsedFiles.length > 0) {
      const addedLines = parsedFiles.reduce((s, f) => s + f.addedLines, 0);
      const removedLines = parsedFiles.reduce((s, f) => s + f.removedLines, 0);
      createdPatch = {
        id: `patch-${Date.now().toString(36)}`,
        incidentId: job.incidentId,
        projectId: job.projectId,
        projectName: job.projectName,
        status: 'PENDING_REVIEW',
        explanation: String(data.response || 'Proposed by Antigravity SDK.'),
        createdAt: new Date().toISOString(),
        addedLines,
        removedLines,
        files: parsedFiles,
      };
      updated.patches.unshift(createdPatch);
      const incRef = pushIncidentTimeline(
        updated,
        job.incidentId,
        'REPAIR_PROPOSED',
        'antigravity-agent',
        `Proposed patch ${createdPatch.id} (+${addedLines}/-${removedLines} across ${parsedFiles.length} file(s)).`
      );
      if (incRef) incRef.proposedPatchId = createdPatch.id;
    }

    // Independent verification inside the isolated worktree (never trust agent claims blindly)
    let verificationPassed = false;
    if (worktreePath && project) {
      pushIncidentTimeline(
        updated,
        job.incidentId,
        'VERIFYING',
        'hygit-verifier',
        `Running independent verification inside ${worktreePath}.`
      );
      saveStore(updated);

      const verifResult = await runProjectScan({
        ...project,
        localPath: worktreePath,
      });
      const postStore = loadStore();
      verifResult.verificationRun.incidentId = job.incidentId;
      verifResult.verificationRun.patchId = createdPatch?.id || null;
      postStore.verifications.unshift(verifResult.verificationRun);

      verificationPassed =
        verifResult.verificationRun.overallResult === 'PASSED' &&
        verifResult.detectedErrors.length === 0;

      const finalIncState = verificationPassed ? 'AWAITING_APPROVAL' : 'FAILED';
      const incAfter = pushIncidentTimeline(
        postStore,
        job.incidentId,
        verificationPassed ? 'VERIFIED' : 'FAILED',
        'hygit-verifier',
        verificationPassed
          ? 'Independent verification PASSED (build, syntax/imports, compilation, tests).'
          : `Independent verification FAILED with ${verifResult.detectedErrors.length} error(s).`
      );
      if (incAfter && verificationPassed) {
        incAfter.verificationRunId = verifResult.verificationRun.id;
        incAfter.status = finalIncState;
        incAfter.timeline.push({
          id: `tl-${Date.now().toString(36)}-appr`,
          state: 'AWAITING_APPROVAL',
          timestamp: new Date().toISOString(),
          actor: 'hygit-verifier',
          note: 'Patch verified; awaiting operator approval in Code Changes.',
        });
      }

      const targetJob = postStore.queue.find((j) => j.id === jobId);
      if (targetJob) {
        targetJob.state = verificationPassed ? 'COMPLETED' : 'FAILED';
        targetJob.updatedAt = new Date().toISOString();
        targetJob.errorMessage = verificationPassed
          ? null
          : 'Independent verification failed after patch.';
      }

      if (project) {
        postStore.gitRepositories = [
          {
            projectId: project.id,
            projectName: project.name,
            connected: true,
            currentBranch: originalBranch,
            originalCommit,
            repairBranch,
            worktreePath,
            changedFiles: parsedFiles.map((f) => f.path),
            hasUncommittedChanges: parsedFiles.length > 0,
            commitHistory: originalCommit
              ? [
                  {
                    hash: originalCommit,
                    message: 'Base commit before isolated repair',
                    author: 'git',
                    timestamp: new Date().toISOString(),
                  },
                ]
              : [],
            pullRequestStatus: 'NONE',
          },
          ...(postStore.gitRepositories || []).filter((g) => g.projectId !== project.id),
        ];
      }

      appendLog(postStore, {
        actor: 'hygit-verifier',
        projectId: job.projectId,
        projectName: job.projectName,
        eventType: 'VERIFICATION_EXECUTED',
        details: `Verification ${verifResult.verificationRun.id} for job ${jobId}: ${verifResult.verificationRun.overallResult}.`,
        severity: verificationPassed ? 'INFO' : 'HIGH',
      });
      saveStore(postStore);
    } else {
      const target = updated.queue.find((j) => j.id === jobId);
      if (target) {
        target.state = 'COMPLETED';
        target.updatedAt = new Date().toISOString();
        target.errorMessage = null;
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
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Agent execution failed';
    const recoverable = /503|429|resource_exhausted|unavailable|timeout|fetch failed|econnrefused/i.test(errMsg);
    const updated = loadStore();
    const target = updated.queue.find((j) => j.id === jobId);
    if (target) {
      if (recoverable && target.attempts <= maxRetries) {
        target.state = 'PENDING';
        target.errorMessage = `Retrying (${target.attempts}/${maxRetries}): ${errMsg}`;
        target.updatedAt = new Date().toISOString();
        setTimeout(() => void processAutoRepairQueue(), 2000 * target.attempts);
      } else {
        target.state = 'FAILED';
        target.errorMessage = errMsg;
        target.updatedAt = new Date().toISOString();
        pushIncidentTimeline(
          updated,
          job.incidentId,
          'FAILED',
          'hygit-auto-repair',
          `Repair failed: ${errMsg}`
        );
      }
    }
    appendLog(updated, {
      actor: 'antigravity-agent',
      projectId: job.projectId,
      projectName: job.projectName,
      eventType: 'AGENT_RESPONSE',
      details: `Job ${jobId} error: ${errMsg}`,
      severity: 'HIGH',
    });
    saveStore(updated);
  }
}

ensureStore();
server.listen(PORT, HOST, () => {
  console.log(`HYGIT API server listening on http://${HOST}:${PORT}/api/v1`);
});
