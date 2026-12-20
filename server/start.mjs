/**
 * HYGIT Development Service Supervisor
 * Manages ordered startup, port/process conflict detection, health checks,
 * log capture (server/logs/), bounded automatic restarts, and graceful shutdown.
 * External databases (Supabase) are never managed/restarted by this supervisor.
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const logDir = path.join(__dirname, 'logs');
fs.mkdirSync(logDir, { recursive: true });

const supervisorLogStream = fs.createWriteStream(
  path.join(logDir, 'supervisor.log'),
  { flags: 'a' }
);

function logSupervisor(msg) {
  const line = `[${new Date().toISOString()}] [supervisor] ${msg}`;
  console.log(line);
  supervisorLogStream.write(`${line}\n`);
}

const venvPython = path.join(rootDir, '.venv', 'bin', 'python');
const pythonBin = fs.existsSync(venvPython) ? venvPython : 'python3';

const SERVICES = [
  {
    name: 'agent',
    port: 4001,
    healthUrl: 'http://127.0.0.1:4001/health',
    cmd: pythonBin,
    args: ['-u', 'server/agent_runtime.py'],
  },
  {
    name: 'backend',
    port: 4000,
    healthUrl: 'http://127.0.0.1:4000/api/v1/health',
    cmd: 'node',
    args: ['server/index.mjs'],
  },
  {
    name: 'frontend',
    port: 5173,
    healthUrl: 'http://127.0.0.1:5173/',
    cmd: 'npm',
    args: ['run', 'dev'],
  },
];

const MAX_RESTARTS_PER_WINDOW = 5;
const RESTART_WINDOW_MS = 60_000;

const managedChildren = new Map();
const startingServices = new Set();
const restartHistory = new Map();
let shuttingDown = false;

function isPortOpen(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    socket.setTimeout(600);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => {
      resolve(false);
    });
  });
}

async function waitForHealth(url, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (shuttingDown) return false;
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 1000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(t);
      if (res.ok || res.status < 500) return true;
    } catch {
      // Wait and retry
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  return false;
}

function canRestart(name) {
  const now = Date.now();
  const prev = (restartHistory.get(name) || []).filter(
    (ts) => now - ts < RESTART_WINDOW_MS
  );
  if (prev.length >= MAX_RESTARTS_PER_WINDOW) {
    restartHistory.set(name, prev);
    return false;
  }
  prev.push(now);
  restartHistory.set(name, prev);
  return true;
}

async function startService(svc) {
  if (shuttingDown || startingServices.has(svc.name)) return;
  startingServices.add(svc.name);

  try {
    if (await isPortOpen(svc.port)) {
      logSupervisor(
        `${svc.name} port ${svc.port} is already in use; reusing existing process (avoiding duplicate spawn).`
      );
      return;
    }

    const logStream = fs.createWriteStream(
      path.join(logDir, `${svc.name}.log`),
      { flags: 'a' }
    );

    logSupervisor(`Starting ${svc.name} (${svc.cmd} ${svc.args.join(' ')})...`);
    const child = spawn(svc.cmd, svc.args, {
      cwd: rootDir,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    managedChildren.set(svc.name, child);

    const forward = (chunk, isErr) => {
      for (const rawLine of chunk.toString().split(/\r?\n/)) {
        if (!rawLine) continue;
        const stamped = `[${new Date().toISOString()}] ${rawLine}`;
        logStream.write(`${stamped}\n`);
        if (isErr) console.error(`[${svc.name}] ${rawLine}`);
        else console.log(`[${svc.name}] ${rawLine}`);
      }
    };

    child.stdout.on('data', (c) => forward(c, false));
    child.stderr.on('data', (c) => forward(c, true));

    child.on('exit', (code, signal) => {
      managedChildren.delete(svc.name);
      logStream.end();
      if (shuttingDown) {
        logSupervisor(`${svc.name} stopped cleanly.`);
        return;
      }
      logSupervisor(
        `${svc.name} exited unexpectedly (code=${code}, signal=${signal}).`
      );
      if (!canRestart(svc.name)) {
        logSupervisor(
          `${svc.name} hit restart limit (${MAX_RESTARTS_PER_WINDOW} restarts in ${RESTART_WINDOW_MS / 1000}s); halting restarts.`
        );
        return;
      }
      const attempts = (restartHistory.get(svc.name) || []).length;
      const delayMs = Math.min(5000, 1000 * attempts);
      logSupervisor(`Restarting ${svc.name} in ${delayMs}ms (attempt ${attempts})...`);
      setTimeout(() => {
        void startService(svc);
      }, delayMs);
    });

    const healthy = await waitForHealth(svc.healthUrl);
    if (healthy) {
      logSupervisor(`${svc.name} is healthy at ${svc.healthUrl}`);
    } else {
      logSupervisor(`WARNING: ${svc.name} did not report healthy within timeout (${svc.healthUrl}).`);
    }
  } finally {
    startingServices.delete(svc.name);
  }
}

async function boot() {
  logSupervisor('HYGIT service supervisor starting (order: agent -> backend -> frontend)...');
  for (const svc of SERVICES) {
    await startService(svc);
  }
  logSupervisor('Supervisor startup sequence complete.');
}

// Periodic health monitor for externally detected port drops
const healthTimer = setInterval(async () => {
  if (shuttingDown) return;
  for (const svc of SERVICES) {
    if (!managedChildren.has(svc.name)) {
      const open = await isPortOpen(svc.port);
      if (!open && canRestart(svc.name)) {
        logSupervisor(`${svc.name} port ${svc.port} is down; recovering service...`);
        void startService(svc);
      }
    }
  }
}, 5000);

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(healthTimer);
  logSupervisor(`Received ${signal}; shutting down managed services...`);
  for (const [name, child] of managedChildren.entries()) {
    logSupervisor(`Stopping ${name} (pid=${child.pid})...`);
    child.kill('SIGTERM');
  }
  setTimeout(() => {
    for (const child of managedChildren.values()) {
      child.kill('SIGKILL');
    }
    supervisorLogStream.end(() => process.exit(0));
  }, 2000);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

void boot();
