import { EventEmitter } from 'node:events';
import type { Reading } from '@iot/shared';
import type { FastifyBaseLogger } from 'fastify';
import { pino } from 'pino';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReadingRepository } from '../readings/readings.repository.js';
import { checkMessage, ReadingIngestor, type MqttSubscriber } from './reading-ingestor.js';

const reading: Reading = {
  deviceId: 'greenhouse-01',
  kind: 'temperature',
  value: 24.5,
  measuredAt: '2026-01-01T12:00:00.000Z',
};
const TOPIC = 'sensors/greenhouse-01/temperature';
const payload = (r: unknown = reading) => Buffer.from(JSON.stringify(r));

describe('checkMessage', () => {
  it('accepts a reading that matches its topic', () => {
    expect(checkMessage(TOPIC, payload())).toEqual({ ok: true, reading });
  });

  it.each([
    ['other/topic', payload(), 'not a reading topic'],
    [TOPIC, Buffer.from('{oops'), 'payload is not valid JSON'],
    [TOPIC, payload({ ...reading, value: 'hot' }), 'value must be a finite number'],
    ['sensors/server-room-01/temperature', payload(), 'payload does not match the topic'],
    ['sensors/greenhouse-01/humidity', payload(), 'payload does not match the topic'],
  ])('rejects %s with %j', (topic, body, error) => {
    expect(checkMessage(topic, body)).toEqual({ ok: false, error });
  });
});

class FakeClient extends EventEmitter implements MqttSubscriber {
  connected = true;
  subscribeAsync = vi.fn().mockResolvedValue([]);
}

const silent = pino({ level: 'silent' }) as unknown as FastifyBaseLogger;

describe('ReadingIngestor', () => {
  let client: FakeClient;
  let saved: Reading[][];
  let repository: ReadingRepository;

  beforeEach(() => {
    vi.useFakeTimers();
    client = new FakeClient();
    saved = [];
    repository = {
      saveMany: vi.fn(async (batch: readonly Reading[]) => {
        saved.push([...batch]);
        return [...batch];
      }),
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('subscribes to every reading topic with QoS 1', async () => {
    await new ReadingIngestor(client, repository, silent).start();
    expect(client.subscribeAsync).toHaveBeenCalledWith('sensors/+/+', { qos: 1 });
  });

  it('subscribes again on every (re)connect', async () => {
    client.connected = false;
    await new ReadingIngestor(client, repository, silent).start();
    expect(client.subscribeAsync).not.toHaveBeenCalled();

    client.emit('connect');
    client.emit('connect');
    expect(client.subscribeAsync).toHaveBeenCalledTimes(2);
  });

  it('stores buffered readings on every flush interval', async () => {
    const ingestor = new ReadingIngestor(client, repository, silent, { flushIntervalMs: 500 });
    await ingestor.start();

    client.emit('message', TOPIC, payload());
    expect(saved).toEqual([]);

    await vi.advanceTimersByTimeAsync(500);
    expect(saved).toEqual([[reading]]);
    expect(ingestor.stats).toMatchObject({ received: 1, stored: 1 });
  });

  it('flushes early when the batch is full', async () => {
    const ingestor = new ReadingIngestor(client, repository, silent, {
      batchSize: 2,
      flushIntervalMs: 60_000,
    });
    await ingestor.start();

    client.emit('message', TOPIC, payload());
    client.emit('message', TOPIC, payload({ ...reading, measuredAt: '2026-01-01T12:00:01.000Z' }));
    await vi.advanceTimersByTimeAsync(0);

    expect(saved).toHaveLength(1);
    expect(saved[0]).toHaveLength(2);
  });

  it('drops invalid messages and counts them', async () => {
    const ingestor = new ReadingIngestor(client, repository, silent);
    await ingestor.start();

    client.emit('message', TOPIC, Buffer.from('garbage'));
    client.emit('message', 'sensors/x/pressure', payload());
    await ingestor.flush();

    expect(saved).toEqual([]);
    expect(ingestor.stats).toMatchObject({ received: 2, rejected: 2, stored: 0 });
  });

  it('counts readings the repository skipped as duplicates', async () => {
    repository.saveMany = vi.fn().mockResolvedValue([]);
    const ingestor = new ReadingIngestor(client, repository, silent);
    await ingestor.start();

    client.emit('message', TOPIC, payload());
    await ingestor.flush();

    expect(ingestor.stats).toMatchObject({ stored: 0, duplicates: 1 });
  });

  it('keeps running after the repository fails', async () => {
    repository.saveMany = vi
      .fn()
      .mockRejectedValueOnce(new Error('database down'))
      .mockResolvedValueOnce([reading]);
    const ingestor = new ReadingIngestor(client, repository, silent);
    await ingestor.start();

    client.emit('message', TOPIC, payload());
    await ingestor.flush();
    client.emit('message', TOPIC, payload({ ...reading, measuredAt: '2026-01-01T12:00:01.000Z' }));
    await ingestor.flush();

    expect(ingestor.stats).toMatchObject({ received: 2, failed: 1, stored: 1 });
  });

  it('never runs two batches at the same time', async () => {
    let active = 0;
    let maxActive = 0;
    repository.saveMany = vi.fn(async (batch: readonly Reading[]) => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 100));
      active--;
      return [...batch];
    });
    const ingestor = new ReadingIngestor(client, repository, silent, { batchSize: 1 });
    await ingestor.start();

    client.emit('message', TOPIC, payload());
    // The first batch is now being stored; the second message arrives meanwhile.
    await vi.advanceTimersByTimeAsync(10);
    client.emit('message', TOPIC, payload({ ...reading, measuredAt: '2026-01-01T12:00:01.000Z' }));
    await vi.advanceTimersByTimeAsync(300);

    expect(repository.saveMany).toHaveBeenCalledTimes(2);
    expect(maxActive).toBe(1);
  });

  it('hands only the inserted readings to onStored', async () => {
    const later = { ...reading, measuredAt: '2026-01-01T12:00:01.000Z' };
    repository.saveMany = vi.fn().mockResolvedValue([later]);
    const onStored = vi.fn().mockResolvedValue(undefined);
    const ingestor = new ReadingIngestor(client, repository, silent, { onStored });
    await ingestor.start();

    client.emit('message', TOPIC, payload());
    client.emit('message', TOPIC, payload(later));
    await ingestor.flush();

    expect(onStored).toHaveBeenCalledWith([later]);
    expect(ingestor.stats).toMatchObject({ stored: 1, duplicates: 1 });
  });

  it('skips onStored when nothing new was inserted', async () => {
    repository.saveMany = vi.fn().mockResolvedValue([]);
    const onStored = vi.fn();
    const ingestor = new ReadingIngestor(client, repository, silent, { onStored });
    await ingestor.start();

    client.emit('message', TOPIC, payload());
    await ingestor.flush();

    expect(onStored).not.toHaveBeenCalled();
  });

  it('keeps the readings stored when onStored fails', async () => {
    const onStored = vi.fn().mockRejectedValue(new Error('alerts down'));
    const ingestor = new ReadingIngestor(client, repository, silent, { onStored });
    await ingestor.start();

    client.emit('message', TOPIC, payload());
    await ingestor.flush();

    expect(ingestor.stats).toMatchObject({ stored: 1, failed: 0 });
  });

  it('stores what is left and stops listening on stop()', async () => {
    const ingestor = new ReadingIngestor(client, repository, silent, { flushIntervalMs: 60_000 });
    await ingestor.start();

    client.emit('message', TOPIC, payload());
    await ingestor.stop();
    client.emit('message', TOPIC, payload());

    expect(saved).toEqual([[reading]]);
    expect(ingestor.stats.received).toBe(1);
  });
});
