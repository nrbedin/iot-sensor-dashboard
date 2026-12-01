// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import type { AlertDto, DeviceSummary } from '@iot/shared';
import { act, cleanup, renderHook } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { queryKeys } from '../api/queries';
import { FakeWebSocket, newClient } from '../test/utils';
import { streamUrl, useStream } from './useStream';

const client = newClient();
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

beforeEach(() => {
  vi.useFakeTimers();
  FakeWebSocket.instances = [];
  vi.stubGlobal('WebSocket', FakeWebSocket);
  client.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const socket = () => FakeWebSocket.instances.at(-1) as FakeWebSocket;

describe('streamUrl', () => {
  it('uses ws on http and wss on https', () => {
    expect(streamUrl({ protocol: 'http:', host: 'localhost:5173' })).toBe(
      'ws://localhost:5173/v1/stream',
    );
    expect(streamUrl({ protocol: 'https:', host: 'iot.example' })).toBe(
      'wss://iot.example/v1/stream',
    );
  });
});

describe('useStream', () => {
  it('goes live when the socket opens', () => {
    const { result } = renderHook(() => useStream('ws://test/v1/stream'), { wrapper });
    expect(result.current).toBe('connecting');
    act(() => socket().open());
    expect(result.current).toBe('live');
  });

  it('applies readings to the cached devices', () => {
    const device: DeviceSummary = {
      id: 'greenhouse-01',
      firstSeenAt: '2026-01-01T11:00:00.000Z',
      lastSeenAt: '2026-01-01T12:00:00.000Z',
      latest: {},
    };
    renderHook(() => useStream('ws://test'), { wrapper });
    act(() => socket().open());
    client.setQueryData(queryKeys.devices, [device]);

    act(() =>
      socket().send({
        type: 'reading',
        data: {
          deviceId: 'greenhouse-01',
          kind: 'humidity',
          value: 71,
          measuredAt: '2026-01-01T12:00:02.000Z',
        },
      }),
    );

    expect(
      client.getQueryData<DeviceSummary[]>(queryKeys.devices)?.[0]?.latest.humidity?.value,
    ).toBe(71);
  });

  it('keeps the open alerts in sync', () => {
    const alert: AlertDto = {
      id: '7',
      deviceId: 'greenhouse-01',
      kind: 'temperature',
      level: 'above',
      limit: 30,
      value: 31,
      startedAt: '2026-01-01T12:00:00.000Z',
      endedAt: null,
    };
    renderHook(() => useStream('ws://test'), { wrapper });
    act(() => socket().open());
    client.setQueryData(queryKeys.activeAlerts, []);

    act(() => socket().send({ type: 'alert.opened', data: alert }));
    expect(client.getQueryData<AlertDto[]>(queryKeys.activeAlerts)).toEqual([alert]);

    act(() =>
      socket().send({
        type: 'alert.closed',
        data: { ...alert, endedAt: '2026-01-01T12:01:00.000Z' },
      }),
    );
    expect(client.getQueryData<AlertDto[]>(queryKeys.activeAlerts)).toEqual([]);
  });

  it('ignores malformed messages', () => {
    renderHook(() => useStream('ws://test'), { wrapper });
    act(() => socket().open());
    expect(() => act(() => socket().onmessage?.({ data: '{not json' }))).not.toThrow();
  });

  it('reconnects with growing delays after the connection drops', () => {
    const { result } = renderHook(() => useStream('ws://test'), { wrapper });
    act(() => socket().drop());
    expect(result.current).toBe('offline');
    expect(FakeWebSocket.instances).toHaveLength(1);

    act(() => vi.advanceTimersByTime(1000));
    expect(FakeWebSocket.instances).toHaveLength(2);

    act(() => socket().drop());
    act(() => vi.advanceTimersByTime(1000));
    expect(FakeWebSocket.instances).toHaveLength(2);
    act(() => vi.advanceTimersByTime(1000));
    expect(FakeWebSocket.instances).toHaveLength(3);
  });

  it('closes the socket and stops retrying on unmount', () => {
    const { unmount } = renderHook(() => useStream('ws://test'), { wrapper });
    const first = socket();
    unmount();
    expect(first.closed).toBe(true);
    act(() => first.drop());
    act(() => vi.advanceTimersByTime(20_000));
    expect(FakeWebSocket.instances).toHaveLength(1);
  });
});
