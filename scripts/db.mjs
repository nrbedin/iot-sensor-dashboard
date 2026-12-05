#!/usr/bin/env node
// Local PostgreSQL 17 for development, with no system install and no Docker.
//
// Uses the `embedded-postgres` npm package (official PostgreSQL binaries).
// Data lives in `.data/postgres` (git-ignored).
//
//   npm run db            start, create the `iot` database, apply migrations; Ctrl+C stops it
//   npm run db -- reset   delete the local data and start from scratch
//
// Connection: postgresql://iot:iot@localhost:54329/iot (override the port with DB_PORT)

import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.PRISMA_HIDE_UPDATE_MESSAGE = '1';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = join(root, '.data', 'postgres');
const port = Number(process.env.DB_PORT ?? 54329);
const user = 'iot';
const password = 'iot';
const database = 'iot';
const url = `postgresql://${user}:${password}@localhost:${port}/${database}`;

// Fail early and clearly if something already listens on the port (often another dev:all).
const portInUse = await new Promise((resolve) => {
  const socket = connect({ port, host: 'localhost' });
  socket.once('connect', () => {
    socket.destroy();
    resolve(true);
  });
  socket.once('error', () => resolve(false));
});
if (portInUse) {
  console.error(
    `Port ${port} is already in use. Is \`npm run db\` or \`npm run dev:all\` already running in another terminal?`,
  );
  process.exit(1);
}

// Imported only now: the package registers exit hooks that print a notice on early exits.
const { default: EmbeddedPostgres } = await import('embedded-postgres');

if (process.argv[2] === 'reset') {
  rmSync(dataDir, { recursive: true, force: true });
  console.log('Local database deleted.');
}

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user,
  password,
  port,
  persistent: true,
  onLog: () => {},
  onError: (message) => console.error(String(message).trim()),
});

if (!existsSync(join(dataDir, 'PG_VERSION'))) {
  console.log(`Creating a new database cluster in ${dataDir}...`);
  await pg.initialise();
}
await pg.start();

const client = pg.getPgClient();
await client.connect();
const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
await client.end();
if (rowCount === 0) await pg.createDatabase(database);

console.log('Applying migrations...');
execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
  cwd: join(root, 'apps', 'api'),
  env: { ...process.env, DATABASE_URL: url },
  stdio: 'inherit',
});

console.log(`\nPostgreSQL is up: ${url}\nPress Ctrl+C to stop.`);

let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  console.log('\nStopping PostgreSQL...');
  await pg.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
