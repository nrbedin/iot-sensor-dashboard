import type { Reading } from '@iot/shared';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '../../../../../test/database.js';
import { createPrismaClient, type PrismaClient } from '../../infra/database.js';
import { PrismaReadingRepository } from './readings.repository.js';

let db: TestDatabase;
let prisma: PrismaClient;
let repository: PrismaReadingRepository;

beforeAll(async () => {
  db = await createTestDatabase();
  prisma = createPrismaClient(db.url);
  repository = new PrismaReadingRepository(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
  await db.drop();
});

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE devices, readings RESTART IDENTITY CASCADE`;
});

const reading = (overrides: Partial<Reading> = {}): Reading => ({
  deviceId: 'greenhouse-01',
  kind: 'temperature',
  value: 24.5,
  measuredAt: '2026-01-01T12:00:00.000Z',
  ...overrides,
});

describe('PrismaReadingRepository.saveMany', () => {
  it('stores readings and registers the device', async () => {
    const inserted = await repository.saveMany([
      reading(),
      reading({ kind: 'humidity', value: 70 }),
      reading({ kind: 'door', value: 1 }),
    ]);

    expect(inserted).toBe(3);
    const rows = await prisma.reading.findMany({ orderBy: { id: 'asc' } });
    expect(rows.map((r) => [r.kind, r.value])).toEqual([
      ['temperature', 24.5],
      ['humidity', 70],
      ['door', 1],
    ]);
    expect(rows[0]?.measuredAt.toISOString()).toBe('2026-01-01T12:00:00.000Z');

    const device = await prisma.device.findUniqueOrThrow({ where: { id: 'greenhouse-01' } });
    expect(device.lastSeenAt.toISOString()).toBe('2026-01-01T12:00:00.000Z');
  });

  it('stores the exact instant, whatever the database time zone', async () => {
    await repository.saveMany([reading({ measuredAt: '2026-01-01T12:00:00.000Z' })]);

    // Read with a plain driver (not Prisma), so a symmetric shift cannot hide the bug.
    const client = new pg.Client({ connectionString: db.url });
    await client.connect();
    try {
      const { rows } = await client.query<{ zone: string; measured: number; seen: number }>(`
        SELECT current_setting('TimeZone') AS zone,
               extract(epoch FROM r.measured_at)::float AS measured,
               extract(epoch FROM d.last_seen_at)::float AS seen
        FROM readings r JOIN devices d ON d.id = r.device_id`);
      const expected = Date.parse('2026-01-01T12:00:00.000Z') / 1000;
      expect(rows).toEqual([{ zone: 'America/Sao_Paulo', measured: expected, seen: expected }]);
    } finally {
      await client.end();
    }
  });

  it('does nothing for an empty batch', async () => {
    expect(await repository.saveMany([])).toBe(0);
    expect(await prisma.device.count()).toBe(0);
  });

  it('skips readings that were already stored (MQTT redelivery)', async () => {
    await repository.saveMany([reading()]);
    const inserted = await repository.saveMany([reading(), reading({ value: 99 })]);

    expect(inserted).toBe(0);
    const rows = await prisma.reading.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.value).toBe(24.5);
  });

  it('keeps the latest last_seen_at even when readings arrive out of order', async () => {
    await repository.saveMany([reading({ measuredAt: '2026-01-01T12:05:00.000Z' })]);
    await repository.saveMany([reading({ measuredAt: '2026-01-01T12:01:00.000Z' })]);

    const device = await prisma.device.findUniqueOrThrow({ where: { id: 'greenhouse-01' } });
    expect(device.lastSeenAt.toISOString()).toBe('2026-01-01T12:05:00.000Z');
    expect(await prisma.reading.count()).toBe(2);
  });

  it('uses the newest reading of the batch for each device', async () => {
    await repository.saveMany([
      reading({ measuredAt: '2026-01-01T12:00:00.000Z' }),
      reading({ measuredAt: '2026-01-01T12:03:00.000Z', kind: 'humidity', value: 60 }),
      reading({ deviceId: 'server-room-01', measuredAt: '2026-01-01T11:00:00.000Z' }),
    ]);

    const devices = await prisma.device.findMany({ orderBy: { id: 'asc' } });
    expect(devices.map((d) => [d.id, d.lastSeenAt.toISOString()])).toEqual([
      ['greenhouse-01', '2026-01-01T12:03:00.000Z'],
      ['server-room-01', '2026-01-01T11:00:00.000Z'],
    ]);
  });
});
