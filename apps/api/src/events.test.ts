import { expect, it, vi } from 'vitest';
import { EventBus } from './events.js';

it('delivers events to subscribers until they unsubscribe', () => {
  const bus = new EventBus();
  const listener = vi.fn();
  const unsubscribe = bus.subscribe(listener);
  const event = {
    type: 'reading',
    data: { deviceId: 'a', kind: 'door', value: 1, measuredAt: '2026-01-01T00:00:00.000Z' },
  } as const;

  bus.publish(event);
  unsubscribe();
  bus.publish(event);

  expect(listener).toHaveBeenCalledOnce();
  expect(listener).toHaveBeenCalledWith(event);
  expect(bus.listenerCount).toBe(0);
});
