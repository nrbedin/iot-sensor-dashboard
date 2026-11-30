import type { Reading, StreamEvent } from '@iot/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '../../../../../test/database.js';
import { EventBus } from '../../events.js';
import { createPrismaClient, type PrismaClient } from '../../infra/database.js';
import { PrismaReadingRepository } from '../readings/readings.repository.js';
import { AlertRepository } from './alerts.repository.js';
import { AlertService } from './alerts.service.js';

let db: TestDatabase;
let prisma: PrismaClient;
let repository: AlertRepository;
let service: AlertService;
let events: StreamEvent[];

beforeAll(async () => {
  db = await createTestDatabase();
  prisma = createPrismaClient(db.url);
  repository = new AlertRepository(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
  await db.drop();
});

const temperature = (second: number, value: number, deviceId = 'greenhouse-01'): Reading => ({
  deviceId,
  kind: 'temperature',
  value,
  measuredAt: `2026-01-01T12:00:${String(second).padStart(2, '0')}.000Z`,
});

/** Stores the readings (alerts reference devices) and runs them through the service. */
async function process(...readings: Reading[]) {
  await new PrismaReadingRepository(prisma).saveMany(readings);
  await service.process(readings);
}

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE devices, readings, alerts RESTART IDENTITY CASCADE`;
  await prisma.threshold.update({ where: { kind: 'temperature' }, data: { min: 10, max: 30 } });
  const bus = new EventBus();
  events = [];
  bus.subscribe((event) => events.push(event));
  service = new AlertService(repository, bus);
  await service.init();
});

describe('AlertService', () => {
  it('loads the default thresholds from the migration', () => {
    expect(service.thresholds()).toEqual(
      expect.arrayContaining([
        { kind: 'temperature', min: 10, max: 30 },
        { kind: 'humidity', min: 30, max: 80 },
        { kind: 'door', min: null, max: 0 },
      ]),
    );
  });

  it('opens one alert while the sensor stays out of range, and closes it when back', async () => {
    await process(temperature(0, 25), temperature(1, 31), temperature(2, 33), temperature(3, 29));

    const alerts = await repository.list({}, 10);
    expect(alerts).toEqual([
      {
        id: '1',
        deviceId: 'greenhouse-01',
        kind: 'temperature',
        level: 'above',
        limit: 30,
        value: 31,
        startedAt: '2026-01-01T12:00:01.000Z',
        endedAt: '2026-01-01T12:00:03.000Z',
      },
    ]);
    expect(events.map((e) => e.type)).toEqual(['alert.opened', 'alert.closed']);
  });

  it('switches from below to above in one step', async () => {
    await process(temperature(0, 5), temperature(1, 35));

    const alerts = await repository.list({}, 10);
    expect(alerts.map((a) => [a.level, a.endedAt])).toEqual([
      ['above', null],
      ['below', '2026-01-01T12:00:01.000Z'],
    ]);
    expect(events.map((e) => e.type)).toEqual(['alert.opened', 'alert.closed', 'alert.opened']);
  });

  it('checks readings in time order, whatever order they arrive in', async () => {
    await process(temperature(2, 25), temperature(1, 31));

    // 12:00:01 (31) opens, 12:00:02 (25) closes.
    const [alert] = await repository.list({}, 10);
    expect(alert).toMatchObject({
      startedAt: '2026-01-01T12:00:01.000Z',
      endedAt: '2026-01-01T12:00:02.000Z',
    });
  });

  it('ignores a reading older than the last one checked', async () => {
    await process(temperature(5, 25));
    await process(temperature(1, 40));

    expect(await repository.list({}, 10)).toEqual([]);
  });

  it('tracks each device separately', async () => {
    await process(temperature(0, 35), temperature(0, 20, 'server-room-01'));

    const alerts = await repository.list({ active: true }, 10);
    expect(alerts.map((a) => a.deviceId)).toEqual(['greenhouse-01']);
  });

  it('picks up open alerts again after a restart', async () => {
    await process(temperature(0, 35));

    const restarted = new AlertService(repository, new EventBus());
    await restarted.init();
    await new PrismaReadingRepository(prisma).saveMany([temperature(1, 36), temperature(2, 20)]);
    await restarted.process([temperature(1, 36), temperature(2, 20)]);

    const alerts = await repository.list({}, 10);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.endedAt).toBe('2026-01-01T12:00:02.000Z');
  });

  it('uses a new threshold from the next reading on', async () => {
    await service.updateThreshold({ kind: 'temperature', min: null, max: 20 });
    await process(temperature(0, 25));

    expect(await repository.list({ active: true }, 10)).toHaveLength(1);
    expect(service.thresholds()).toContainEqual({ kind: 'temperature', min: null, max: 20 });
  });

  it('rejects a threshold whose min is above its max', async () => {
    await expect(
      service.updateThreshold({ kind: 'temperature', min: 30, max: 10 }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('never lets two alerts be open for the same sensor (database constraint)', async () => {
    await process(temperature(0, 35));
    await expect(
      repository.open({
        deviceId: 'greenhouse-01',
        kind: 'temperature',
        level: 'above',
        limit: 30,
        value: 40,
        startedAt: '2026-01-01T12:00:09.000Z',
      }),
    ).rejects.toThrow();
  });
});
