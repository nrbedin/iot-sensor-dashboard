import type { Reading, SensorKind } from './sensor.js';

/** Shapes returned by the API, shared with the dashboard. Dates are ISO 8601 strings. */

export interface LatestValue {
  value: number;
  measuredAt: string;
}

export interface DeviceSummary {
  id: string;
  firstSeenAt: string;
  lastSeenAt: string;
  /** Most recent reading per sensor kind. */
  latest: Partial<Record<SensorKind, LatestValue>>;
}

export interface SeriesPoint {
  /** Start of the time bucket. */
  bucket: string;
  avg: number;
  min: number;
  max: number;
  count: number;
}

export interface ThresholdDto {
  kind: SensorKind;
  min: number | null;
  max: number | null;
}

export interface AlertDto {
  id: string;
  deviceId: string;
  kind: SensorKind;
  level: 'below' | 'above';
  /** The bound that was crossed. */
  limit: number;
  /** The reading that opened the alert. */
  value: number;
  startedAt: string;
  /** Null while the alert is open. */
  endedAt: string | null;
}

/** Messages pushed over the WebSocket at `/v1/stream`. */
export type StreamEvent =
  | { type: 'reading'; data: Reading }
  | { type: 'alert.opened'; data: AlertDto }
  | { type: 'alert.closed'; data: AlertDto };
