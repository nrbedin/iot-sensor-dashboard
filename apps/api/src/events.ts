import { EventEmitter } from 'node:events';
import type { StreamEvent } from '@iot/shared';

export type StreamListener = (event: StreamEvent) => void;

/** In-process pub/sub between ingestion, alerts and WebSocket clients. */
export class EventBus {
  private readonly emitter = new EventEmitter().setMaxListeners(0);

  publish(event: StreamEvent): void {
    this.emitter.emit('event', event);
  }

  /** @returns a function that removes the listener */
  subscribe(listener: StreamListener): () => void {
    this.emitter.on('event', listener);
    return () => this.emitter.off('event', listener);
  }

  get listenerCount(): number {
    return this.emitter.listenerCount('event');
  }
}
