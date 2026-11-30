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

    expect(inserted).toHaveLength(3);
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
    expect(await repository.saveMany([])).toEqual([]);
    expect(await prisma.device.count()).toBe(0);
  });

  it('skips readings that were already stored (MQTT redelivery)', async () => {
    await repository.saveMany([reading()]);
    const inserted = await repository.saveMany([reading(), reading({ value: 99 })]);

    expect(inserted).toEqual([]);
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

describe('PrismaReadingRepository queries', () => {
  const at = (minute: number, second = 0) =>
    `2026-01-01T12:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}.000Z`;

  beforeEach(async () => {
    await repository.saveMany([
      reading({ measuredAt: at(0), value: 20 }),
      reading({ measuredAt: at(0, 30), value: 22 }),
      reading({ measuredAt: at(1), value: 30 }),
      reading({ measuredAt: at(2), value: 25 }),
      reading({ kind: 'humidity', measuredAt: at(2), value: 70 }),
      reading({ deviceId: 'server-room-01', measuredAt: at(1), value: 21 }),
    ]);
  });

  it('lists the newest readings oldest first', async () => {
    const rows = await repository.list({ deviceId: 'greenhouse-01', kind: 'temperature' }, 2);
    expect(rows.map((r) => r.measuredAt)).toEqual([at(1), at(2)]);
  });

  it('filters by time range (inclusive)', async () => {
    const rows = await repository.list(
      { kind: 'temperature', from: new Date(at(0, 30)), to: new Date(at(1)) },
      100,
    );
    expect(rows.map((r) => [r.deviceId, r.value])).toEqual([
      ['greenhouse-01', 22],
      ['greenhouse-01', 30],
      ['server-room-01', 21],
    ]);
  });

  it('aggregates a series per bucket', async () => {
    const series = await repository.series({
      deviceId: 'greenhouse-01',
      kind: 'temperature',
      from: new Date(at(0)),
      to: new Date(at(5)),
      bucketSeconds: 60,
    });
    expect(series).toEqual([
      { bucket: at(0), avg: 21, min: 20, max: 22, count: 2 },
      { bucket: at(1), avg: 30, min: 30, max: 30, count: 1 },
      { bucket: at(2), avg: 25, min: 25, max: 25, count: 1 },
    ]);
  });

  it('lists devices with the latest value of each sensor', async () => {
    expect(await repository.devices()).toEqual([
      {
        id: 'greenhouse-01',
        firstSeenAt: expect.any(String),
        lastSeenAt: at(2),
        latest: {
          temperature: { value: 25, measuredAt: at(2) },
          humidity: { value: 70, measuredAt: at(2) },
        },
      },
      {
        id: 'server-room-01',
        firstSeenAt: expect.any(String),
        lastSeenAt: at(1),
        latest: { temperature: { value: 21, measuredAt: at(1) } },
      },
    ]);
  });
});
