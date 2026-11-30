import type { AddressInfo } from 'node:net';
import type { Reading, StreamEvent } from '@iot/shared';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '../../../test/database.js';
import { buildApp } from './app.js';
import { createServices, type Services } from './container.js';
import { createPrismaClient, type PrismaClient } from './infra/database.js';

let db: TestDatabase;
let prisma: PrismaClient;
let services: Services;
let app: FastifyInstance;

const at = (minute: number) => `2026-01-01T12:${String(minute).padStart(2, '0')}:00.000Z`;

const readings: Reading[] = [
  { deviceId: 'greenhouse-01', kind: 'temperature', value: 24, measuredAt: at(0) },
  { deviceId: 'greenhouse-01', kind: 'temperature', value: 26, measuredAt: at(1) },
  { deviceId: 'greenhouse-01', kind: 'humidity', value: 70, measuredAt: at(1) },
  { deviceId: 'server-room-01', kind: 'temperature', value: 21, measuredAt: at(1) },
];

beforeAll(async () => {
  db = await createTestDatabase();
  prisma = createPrismaClient(db.url);
});

afterAll(async () => {
  await prisma.$disconnect();
  await db.drop();
});

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE devices, readings, alerts RESTART IDENTITY CASCADE`;
  await prisma.threshold.update({ where: { kind: 'temperature' }, data: { min: 10, max: 30 } });
  services = await createServices(prisma);
  await services.readings.saveMany(readings);
  app = await buildApp({ logLevel: 'silent', services });
  return () => app.close();
});

const get = async (url: string) => {
  const response = await app.inject({ method: 'GET', url });
  return { status: response.statusCode, body: response.json() };
};

describe('GET /v1/devices', () => {
  it('lists devices with their latest values', async () => {
    const { status, body } = await get('/v1/devices');
    expect(status).toBe(200);
    expect(body.map((d: { id: string }) => d.id)).toEqual(['greenhouse-01', 'server-room-01']);
    expect(body[0].latest).toEqual({
      temperature: { value: 26, measuredAt: at(1) },
      humidity: { value: 70, measuredAt: at(1) },
    });
  });
});

describe('GET /v1/readings', () => {
  it('filters by device and kind', async () => {
    const { body } = await get('/v1/readings?deviceId=greenhouse-01&kind=temperature');
    expect(body.map((r: Reading) => r.value)).toEqual([24, 26]);
  });

  it('applies limit, keeping the newest', async () => {
    const { body } = await get('/v1/readings?kind=temperature&limit=1');
    expect(body).toHaveLength(1);
    expect(body[0].measuredAt).toBe(at(1));
  });

  it('filters by time range', async () => {
    const { body } = await get(`/v1/readings?from=${at(1)}&to=${at(1)}`);
    expect(body).toHaveLength(3);
  });

  it.each([
    ['kind=pressure', 'kind'],
    ['limit=0', 'limit'],
    ['limit=99999', 'limit'],
    ['from=yesterday', 'from'],
    ['deviceId=Bad%20Id', 'deviceId'],
  ])('rejects %s', async (query, field) => {
    const { status, body } = await get(`/v1/readings?${query}`);
    expect(status).toBe(400);
    expect(body.message).toContain(field);
  });

  it('rejects from after to', async () => {
    const { status, body } = await get(`/v1/readings?from=${at(5)}&to=${at(1)}`);
    expect(status).toBe(400);
    expect(body.message).toBe('from must be before to');
  });
});

describe('GET /v1/readings/series', () => {
  it('aggregates per bucket', async () => {
    const { status, body } = await get(
      `/v1/readings/series?deviceId=greenhouse-01&kind=temperature&from=${at(0)}&to=${at(10)}&bucketSeconds=120`,
    );
    expect(status).toBe(200);
    expect(body).toEqual([{ bucket: at(0), avg: 25, min: 24, max: 26, count: 2 }]);
  });

  it('requires device and kind', async () => {
    expect((await get('/v1/readings/series?kind=temperature')).status).toBe(400);
  });

  it('refuses ranges with too many buckets', async () => {
    const { status, body } = await get(
      '/v1/readings/series?deviceId=greenhouse-01&kind=temperature&from=2020-01-01T00:00:00Z&to=2026-01-01T00:00:00Z&bucketSeconds=1',
    );
    expect(status).toBe(400);
    expect(body.message).toContain('buckets');
  });
});

describe('alerts and thresholds', () => {
  it('lists thresholds', async () => {
    const { body } = await get('/v1/thresholds');
    expect(body).toContainEqual({ kind: 'temperature', min: 10, max: 30 });
  });

  it('updates a threshold', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: '/v1/thresholds/temperature',
      payload: { min: null, max: 25 },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ kind: 'temperature', min: null, max: 25 });
    expect((await get('/v1/thresholds')).body).toEqual([
      { kind: 'temperature', min: null, max: 25 },
      { kind: 'humidity', min: 30, max: 80 },
      { kind: 'door', min: null, max: 0 },
    ]);
  });

  it.each([
    [{ min: 30, max: 10 }, 'min must be less than or equal to max'],
    [{ min: 'low', max: 10 }, 'min'],
    [{ max: 10 }, 'min'],
  ])('rejects the threshold %j', async (payload, message) => {
    const response = await app.inject({
      method: 'PUT',
      url: '/v1/thresholds/temperature',
      payload,
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().message).toContain(message);
  });

  it('lists alerts, filtering open ones', async () => {
    await services.readings.saveMany([
      { deviceId: 'greenhouse-01', kind: 'temperature', value: 35, measuredAt: at(2) },
      { deviceId: 'greenhouse-01', kind: 'temperature', value: 25, measuredAt: at(3) },
      { deviceId: 'server-room-01', kind: 'temperature', value: 40, measuredAt: at(3) },
    ]);
    await services.alerts.process([
      { deviceId: 'greenhouse-01', kind: 'temperature', value: 35, measuredAt: at(2) },
      { deviceId: 'greenhouse-01', kind: 'temperature', value: 25, measuredAt: at(3) },
      { deviceId: 'server-room-01', kind: 'temperature', value: 40, measuredAt: at(3) },
    ]);

    expect((await get('/v1/alerts')).body).toHaveLength(2);
    const open = (await get('/v1/alerts?active=true')).body;
    expect(open).toEqual([expect.objectContaining({ deviceId: 'server-room-01', endedAt: null })]);
    const closed = (await get('/v1/alerts?active=false')).body;
    expect(closed).toEqual([expect.objectContaining({ deviceId: 'greenhouse-01', value: 35 })]);
  });
});

describe('WebSocket /v1/stream', () => {
  // A real socket and Node's built-in WebSocket client, as a browser would connect.
  const connect = async () => {
    await app.listen({ port: 0, host: '127.0.0.1' });
    const { port } = app.server.address() as AddressInfo;
    const ws = new WebSocket(`ws://127.0.0.1:${port}/v1/stream`);
    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error('could not connect'));
    });
    return ws;
  };

  it('pushes every event published on the bus', async () => {
    const ws = await connect();
    const received = new Promise<StreamEvent>((resolve) => {
      ws.onmessage = (message) => resolve(JSON.parse(String(message.data)));
    });

    const event: StreamEvent = { type: 'reading', data: readings[0] as Reading };
    services.bus.publish(event);

    expect(await received).toEqual(event);
    ws.close();
  });

  it('stops sending to a client after it disconnects', async () => {
    const ws = await connect();
    await expect.poll(() => services.bus.listenerCount).toBe(1);

    ws.close();
    await expect.poll(() => services.bus.listenerCount).toBe(0);
  });
});

describe('OpenAPI', () => {
  it('documents the data routes', async () => {
    const spec = (await get('/docs/json')).body;
    expect(Object.keys(spec.paths)).toEqual(
      expect.arrayContaining([
        '/v1/devices',
        '/v1/readings',
        '/v1/readings/series',
        '/v1/alerts',
        '/v1/thresholds',
        '/v1/thresholds/{kind}',
      ]),
    );
    expect(spec.info.description).toContain('/v1/stream');
    expect(spec.components.schemas.Reading).toBeDefined();
  });
});
