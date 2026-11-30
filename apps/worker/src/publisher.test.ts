import { createServer, type AddressInfo, type Server } from 'node:net';
import { Aedes } from 'aedes';
import { decodeReading, READINGS_TOPIC_FILTER, type Reading } from '@iot/shared';
import { connectAsync, type MqttClient } from 'mqtt';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { publishReadings, type MqttPublisher } from './publisher.js';

const readings: Reading[] = [
  {
    deviceId: 'greenhouse-01',
    kind: 'temperature',
    value: 24.1,
    measuredAt: '2026-01-01T12:00:00.000Z',
  },
  { deviceId: 'greenhouse-01', kind: 'door', value: 1, measuredAt: '2026-01-01T12:00:00.000Z' },
];

describe('publishReadings', () => {
  it('publishes each reading as JSON on its topic with QoS 1', async () => {
    const client: MqttPublisher = { publishAsync: vi.fn().mockResolvedValue(undefined) };

    await publishReadings(client, readings);

    expect(client.publishAsync).toHaveBeenCalledTimes(2);
    expect(client.publishAsync).toHaveBeenCalledWith(
      'sensors/greenhouse-01/temperature',
      JSON.stringify(readings[0]),
      { qos: 1 },
    );
    expect(client.publishAsync).toHaveBeenCalledWith(
      'sensors/greenhouse-01/door',
      JSON.stringify(readings[1]),
      { qos: 1 },
    );
  });

  it('fails when the client fails', async () => {
    const client: MqttPublisher = { publishAsync: vi.fn().mockRejectedValue(new Error('offline')) };
    await expect(publishReadings(client, readings)).rejects.toThrow('offline');
  });
});

describe('publishReadings through a real broker', () => {
  let broker: Aedes;
  let server: Server;
  let url: string;
  const clients: MqttClient[] = [];

  beforeAll(async () => {
    broker = await Aedes.createBroker();
    server = createServer(broker.handle);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `mqtt://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await Promise.all(clients.map((c) => c.endAsync()));
    await new Promise<void>((resolve) => broker.close(() => resolve()));
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('delivers readings that a subscriber can decode', async () => {
    const subscriber = await connectAsync(url);
    const publisher = await connectAsync(url);
    clients.push(subscriber, publisher);
    await subscriber.subscribeAsync(READINGS_TOPIC_FILTER, { qos: 1 });

    const received = new Promise<{ topic: string; reading: unknown }[]>((resolve) => {
      const messages: { topic: string; reading: unknown }[] = [];
      subscriber.on('message', (topic, payload) => {
        messages.push({ topic, reading: decodeReading(payload) });
        if (messages.length === readings.length) resolve(messages);
      });
    });

    await publishReadings(publisher, readings);

    const messages = await received;
    expect(messages).toEqual(
      expect.arrayContaining([
        { topic: 'sensors/greenhouse-01/temperature', reading: { ok: true, value: readings[0] } },
        { topic: 'sensors/greenhouse-01/door', reading: { ok: true, value: readings[1] } },
      ]),
    );
  });
});
