// Vitest global setup: provides a PostgreSQL server with a migrated template database.
//
// - TEST_DATABASE_URL set (CI): uses that server (an admin connection, e.g. to `postgres`).
// - Otherwise: starts a throwaway embedded PostgreSQL 17 on a free port.
//
// Each test file then clones the template into its own database (see test/database.ts),
// so files can run in parallel without sharing data.

import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import type { TestProject } from 'vitest/node';

export const TEMPLATE_DATABASE = 'iot_test_template';

declare module 'vitest' {
  export interface ProvidedContext {
    adminDatabaseUrl: string;
  }
}

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

function withDatabase(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

export default async function setup(project: TestProject) {
  let adminUrl = process.env.TEST_DATABASE_URL;
  let embedded: EmbeddedPostgres | undefined;

  if (!adminUrl) {
    const port = await freePort();
    embedded = new EmbeddedPostgres({
      databaseDir: mkdtempSync(join(tmpdir(), 'iot-test-pg-')),
      user: 'postgres',
      password: 'postgres',
      port,
      persistent: false,
      onLog: () => {},
    });
    await embedded.initialise();
    await embedded.start();
    adminUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`;
  }

  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${TEMPLATE_DATABASE}`);
  await admin.query(`CREATE DATABASE ${TEMPLATE_DATABASE}`);
  // A non-UTC default zone (like a developer machine in Brazil) exposes time zone bugs
  // that a UTC-only CI would hide. Clones inherit this setting.
  await admin.query(`ALTER DATABASE ${TEMPLATE_DATABASE} SET timezone = 'America/Sao_Paulo'`);
  await admin.end();

  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: join(import.meta.dirname, '..', 'apps', 'api'),
    env: {
      ...process.env,
      DATABASE_URL: withDatabase(adminUrl, TEMPLATE_DATABASE),
      PRISMA_HIDE_UPDATE_MESSAGE: '1',
    },
    stdio: 'pipe',
  });

  project.provide('adminDatabaseUrl', adminUrl);

  return async () => {
    await embedded?.stop();
  };
}
