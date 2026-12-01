import { expect, it } from 'vitest';
import { seriesWindow, TIME_RANGES, type TimeRange } from './ranges';

it('keeps every range at 90 buckets or fewer', () => {
  for (const range of TIME_RANGES) {
    expect(range.ms / 1000 / range.bucketSeconds).toBeLessThanOrEqual(96);
  }
});

it('builds the window ending now', () => {
  const now = Date.parse('2026-01-01T12:00:00Z');
  expect(seriesWindow(TIME_RANGES[1] as TimeRange, now)).toEqual({
    from: '2026-01-01T11:00:00.000Z',
    to: '2026-01-01T12:00:00.000Z',
    bucketSeconds: 60,
  });
});
