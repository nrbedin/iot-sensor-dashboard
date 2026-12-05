#!/usr/bin/env node
// Starts the whole system for local development in one terminal, without Docker:
// PostgreSQL, MQTT broker, API, simulator and dashboard. Ctrl+C stops everything.
//
//   npm run dev:all
//
// The database starts first; the rest waits until it accepts connections,
// because the API loads thresholds and open alerts at startup.

import { spawn } from 'node:child_process';

const COLORS = { db: 34, broker: 35, api: 32, worker: 33, dashboard: 36 };
const children = [];
let stopping = false;

function start(name, command, { readyWhen } = {}) {
  const child = spawn(command, { shell: true, env: process.env, detached: true });
  children.push(child);
  const prefix = `\x1b[${COLORS[name]}m${name.padEnd(9)}\x1b[0m│ `;
  let ready;
  const readyPromise = new Promise((resolve) => (ready = resolve));
  if (!readyWhen) ready();

  const onData = (chunk) => {
    for (const line of chunk.toString().split('\n')) {
      if (!line.trim()) continue;
      process.stdout.write(prefix + line + '\n');
      if (readyWhen && line.includes(readyWhen)) ready();
    }
  };
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  child.on('exit', (code) => {
    ready(); // never leave the startup waiting on a process that is gone
    if (!stopping) {
      process.stdout.write(`${prefix}exited with code ${code}; stopping everything\n`);
      stop(1);
    }
  });
  return readyPromise;
}

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    // Negative pid: signal the whole process group (npm, tsx, vite and their children).
    try {
      process.kill(-child.pid, 'SIGINT');
    } catch {
      // Already gone.
    }
  }
  setTimeout(() => process.exit(code), 3000);
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

await start('db', 'npm run db', { readyWhen: 'PostgreSQL is up' });
if (stopping) await new Promise(() => {}); // stop() exits the process
await start('broker', 'npm run broker', { readyWhen: 'MQTT broker on' });
if (stopping) await new Promise(() => {});
start('api', 'npm run dev -w @iot/api');
start('worker', 'npm run dev -w @iot/worker');
start('dashboard', 'npm run dev -w @iot/dashboard');

process.stdout.write(
  '\n  Dashboard  http://localhost:5173\n  API docs   http://localhost:3000/docs\n  Ctrl+C stops everything\n\n',
);
