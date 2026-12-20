import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const venvPython = path.join(rootDir, '.venv', 'bin', 'python');
const pythonBin = fs.existsSync(venvPython) ? venvPython : 'python3';

const procs = [
  { name: 'agent', cmd: pythonBin, args: ['server/agent_runtime.py'] },
  { name: 'backend', cmd: 'node', args: ['server/index.mjs'] },
  { name: 'frontend', cmd: 'npm', args: ['run', 'dev'] },
];

const children = procs.map(({ name, cmd, args }) => {
  const child = spawn(cmd, args, {
    cwd: rootDir,
    stdio: ['inherit', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/)) {
      if (line) console.log(`[${name}] ${line}`);
    }
  });
  child.stderr.on('data', (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/)) {
      if (line) console.error(`[${name}] ${line}`);
    }
  });
  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return child;
});

function shutdown() {
  for (const child of children) {
    child.kill('SIGTERM');
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
