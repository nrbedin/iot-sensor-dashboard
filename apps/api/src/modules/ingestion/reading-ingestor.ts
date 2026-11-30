import { decodeReading, parseReadingTopic, READINGS_TOPIC_FILTER, type Reading } from '@iot/shared';
import type { FastifyBaseLogger } from 'fastify';
import type { ReadingRepository } from '../readings/readings.repository.js';

type MessageHandler = (topic: string, payload: Buffer) => void;

/** The part of an MQTT client the ingestor needs (matches `mqtt`'s `MqttClient`). */
export interface MqttSubscriber {
  connected: boolean;
  subscribeAsync(filter: string, options: { qos: 0 | 1 | 2 }): Promise<unknown>;
  on(event: 'message', handler: MessageHandler): unknown;
  on(event: 'connect', handler: () => void): unknown;
  removeListener(event: 'message', handler: MessageHandler): unknown;
  removeListener(event: 'connect', handler: () => void): unknown;
}

export interface IngestorOptions {
  /** Flush as soon as this many readings are buffered. */
  batchSize?: number;
  /** Flush whatever is buffered at least this often. */
  flushIntervalMs?: number;
}

export interface IngestorStats {
  received: number;
  stored: number;
  duplicates: number;
  rejected: number;
  failed: number;
}

export type MessageCheck = { ok: true; reading: Reading } | { ok: false; error: string };

/** Validates an MQTT message: a valid reading whose device and kind match the topic. */
export function checkMessage(topic: string, payload: Buffer | string): MessageCheck {
  const target = parseReadingTopic(topic);
  if (!target) return { ok: false, error: 'not a reading topic' };
  const decoded = decodeReading(payload);
  if (!decoded.ok) return { ok: false, error: decoded.error };
  const reading = decoded.value;
  if (reading.deviceId !== target.deviceId || reading.kind !== target.kind) {
    return { ok: false, error: 'payload does not match the topic' };
  }
  return { ok: true, reading };
}

/**
 * Subscribes to every reading topic, validates each message and stores
 * readings in batches. Invalid messages are logged and dropped; a batch that
 * fails to store is logged and dropped too (the broker keeps no history).
 */
export class ReadingIngestor {
  private buffer: Reading[] = [];
  private timer: NodeJS.Timeout | undefined;
  private flushing: Promise<void> = Promise.resolve();
  private readonly batchSize: number;
  private readonly flushIntervalMs: number;
  readonly stats: IngestorStats = { received: 0, stored: 0, duplicates: 0, rejected: 0, failed: 0 };

  constructor(
    private readonly client: MqttSubscriber,
    private readonly repository: ReadingRepository,
    private readonly log: FastifyBaseLogger,
    options: IngestorOptions = {},
  ) {
    this.batchSize = options.batchSize ?? 100;
    this.flushIntervalMs = options.flushIntervalMs ?? 500;
  }

  async start(): Promise<void> {
    this.client.on('message', this.onMessage);
    // A reconnect may come with a clean session, so subscribe on every connect.
    this.client.on('connect', this.onConnect);
    if (this.client.connected) await this.subscribe();
    this.timer = setInterval(() => void this.flush(), this.flushIntervalMs);
  }

  /** Stops listening and stores whatever is still buffered. */
  async stop(): Promise<void> {
    clearInterval(this.timer);
    this.client.removeListener('message', this.onMessage);
    this.client.removeListener('connect', this.onConnect);
    await this.flush();
  }

  /** Stores the buffered readings. Calls are serialized so batches never overlap. */
  flush(): Promise<void> {
    this.flushing = this.flushing.then(() => this.store());
    return this.flushing;
  }

  private readonly onConnect = () => {
    this.subscribe().catch((error: unknown) =>
      this.log.error({ err: error }, 'could not subscribe to readings'),
    );
  };

  private readonly onMessage: MessageHandler = (topic, payload) => {
    this.stats.received++;
    const result = checkMessage(topic, payload);
    if (!result.ok) {
      this.stats.rejected++;
      this.log.warn({ topic, reason: result.error }, 'rejected MQTT message');
      return;
    }
    this.buffer.push(result.reading);
    if (this.buffer.length >= this.batchSize) void this.flush();
  };

  private async subscribe(): Promise<void> {
    await this.client.subscribeAsync(READINGS_TOPIC_FILTER, { qos: 1 });
    this.log.info({ filter: READINGS_TOPIC_FILTER }, 'subscribed to readings');
  }

  private async store(): Promise<void> {
    if (this.buffer.length === 0) return;
    const batch = this.buffer;
    this.buffer = [];
    try {
      const inserted = await this.repository.saveMany(batch);
      this.stats.stored += inserted;
      this.stats.duplicates += batch.length - inserted;
      this.log.debug({ inserted, batch: batch.length }, 'stored readings');
    } catch (error) {
      this.stats.failed += batch.length;
      this.log.error({ err: error, batch: batch.length }, 'could not store readings');
    }
  }
}
