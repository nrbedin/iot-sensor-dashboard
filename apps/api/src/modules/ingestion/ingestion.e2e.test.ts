// End to end: an MQTT client publishes through a real broker, the ingestor
// stores the readings in a real PostgreSQL database.
import { createServer, type AddressInfo, type Server } from 'node:net';
import { readingTopic, type Reading } from '@iot/shared';
import { Aedes } from 'aedes';
import type { FastifyBaseLogger } from 'fastify';
import { connectAsync, type MqttClient } from 'mqtt';
import { pino } from 'pino';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createTestDatabase, type TestDatabase } from '../../../../../test/database.js';
import { createPrismaClient, type PrismaClient } from '../../infra/database.js';
import { PrismaReadingRepository } from '../readings/readings.repository.js';
import { ReadingIngestor } from './reading-ingestor.js';

let broker: Aedes;
let server: Server;
let db: TestDatabase;
let prisma: PrismaClient;
let subscriber: MqttClient;
let publisher: MqttClient;
let ingestor: ReadingIngestor;

beforeAll(async () => {
  broker = await Aedes.createBroker();
  server = createServer(broker.handle);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `mqtt://127.0.0.1:${(server.address() as AddressInfo).port}`;

  db = await createTestDatabase();
  prisma = createPrismaClient(db.url);
  subscriber = await connectAsync(url);
  publisher = await connectAsync(url);

  const log = pino({ level: 'silent' }) as unknown as FastifyBaseLogger;
  ingestor = new ReadingIngestor(subscriber, new PrismaReadingRepository(prisma), log, {
    flushIntervalMs: 50,
  });
  await ingestor.start();
});

afterAll(async () => {
  await ingestor.stop();
  await Promise.all([subscriber.endAsync(), publisher.endAsync()]);
  await new Promise<void>((resolve) => broker.close(() => resolve()));
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.$disconnect();
  await db.drop();
});

it('stores valid readings published over MQTT and ignores invalid ones', async () => {
  const readings: Reading[] = [
    {
      deviceId: 'greenhouse-01',
      kind: 'temperature',
      value: 31.2,
      measuredAt: '2026-01-01T12:00:00.000Z',
    },
    { deviceId: 'greenhouse-01', kind: 'door', value: 1, measuredAt: '2026-01-01T12:00:00.000Z' },
    {
      deviceId: 'server-room-01',
      kind: 'humidity',
      value: 44.9,
      measuredAt: '2026-01-01T12:00:00.000Z',
    },
  ];
  for (const r of readings) {
    await publisher.publishAsync(readingTopic(r.deviceId, r.kind), JSON.stringify(r), { qos: 1 });
  }
  await publisher.publishAsync('sensors/greenhouse-01/temperature', 'not json', { qos: 1 });
  // The same message again, as a QoS 1 redelivery would do.
  const first = readings[0] as Reading;
  await publisher.publishAsync(readingTopic(first.deviceId, first.kind), JSON.stringify(first), {
    qos: 1,
  });

  await vi.waitFor(
    () => {
      expect(ingestor.stats.received).toBe(5);
      expect(ingestor.stats.stored + ingestor.stats.duplicates).toBe(4);
    },
    { timeout: 3000 },
  );

  expect(ingestor.stats).toMatchObject({ stored: 3, duplicates: 1, rejected: 1, failed: 0 });
  expect(await prisma.reading.count()).toBe(3);
  expect((await prisma.device.findMany({ orderBy: { id: 'asc' } })).map((d) => d.id)).toEqual([
    'greenhouse-01',
    'server-room-01',
  ]);
});
