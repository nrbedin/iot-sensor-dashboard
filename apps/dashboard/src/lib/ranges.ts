export interface TimeRange {
  id: '15m' | '1h' | '6h' | '24h';
  label: string;
  ms: number;
  /** Bucket size that keeps the chart around 90 points or fewer. */
  bucketSeconds: number;
}

export const TIME_RANGES: readonly TimeRange[] = [
  { id: '15m', label: '15 min', ms: 15 * 60_000, bucketSeconds: 10 },
  { id: '1h', label: '1 h', ms: 60 * 60_000, bucketSeconds: 60 },
  { id: '6h', label: '6 h', ms: 6 * 60 * 60_000, bucketSeconds: 300 },
  { id: '24h', label: '24 h', ms: 24 * 60 * 60_000, bucketSeconds: 900 },
];

export function seriesWindow(range: TimeRange, now: number = Date.now()) {
  return {
    from: new Date(now - range.ms).toISOString(),
    to: new Date(now).toISOString(),
    bucketSeconds: range.bucketSeconds,
  };
}
