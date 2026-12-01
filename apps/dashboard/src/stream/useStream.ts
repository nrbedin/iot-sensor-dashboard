import type { AlertDto, DeviceSummary, StreamEvent } from '@iot/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { queryKeys } from '../api/queries';
import { applyAlert, applyReading } from './apply-event';

export type StreamStatus = 'connecting' | 'live' | 'offline';

const MAX_RETRY_MS = 10_000;

export function streamUrl(location: Pick<Location, 'protocol' | 'host'>): string {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/v1/stream`;
}

/**
 * Connects to the API's WebSocket and applies each event to the query cache,
 * so cards and alerts update without polling. Reconnects with backoff.
 */
export function useStream(url: string = streamUrl(window.location)): StreamStatus {
  const client = useQueryClient();
  const [status, setStatus] = useState<StreamStatus>('connecting');

  useEffect(() => {
    let socket: WebSocket | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let retryMs = 1000;
    let stopped = false;

    const onEvent = (event: StreamEvent) => {
      if (event.type === 'reading') {
        client.setQueryData<DeviceSummary[]>(queryKeys.devices, (devices) =>
          applyReading(devices, event.data),
        );
        return;
      }
      client.setQueryData<AlertDto[]>(queryKeys.activeAlerts, (active) =>
        applyAlert(active, event),
      );
      if (event.type === 'alert.closed') {
        void client.invalidateQueries({ queryKey: queryKeys.recentAlerts });
      }
    };

    const connect = () => {
      setStatus('connecting');
      socket = new WebSocket(url);
      socket.onopen = () => {
        retryMs = 1000;
        setStatus('live');
        // Catch up on whatever happened while disconnected.
        void client.invalidateQueries({ queryKey: queryKeys.devices });
        void client.invalidateQueries({ queryKey: ['alerts'] });
      };
      socket.onmessage = (message) => {
        try {
          onEvent(JSON.parse(String(message.data)) as StreamEvent);
        } catch {
          // Ignore malformed messages.
        }
      };
      socket.onclose = () => {
        if (stopped) return;
        setStatus('offline');
        retryTimer = setTimeout(connect, retryMs);
        retryMs = Math.min(retryMs * 2, MAX_RETRY_MS);
      };
    };

    connect();
    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      socket?.close();
    };
  }, [client, url]);

  return status;
}
