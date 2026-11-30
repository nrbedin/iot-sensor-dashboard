import { describe, expect, it } from 'vitest';
import type { Reading } from './sensor.js';
import { evaluateThreshold, type Threshold } from './threshold.js';

const reading = (kind: Reading['kind'], value: number): Reading => ({
  deviceId: 'greenhouse-01',
  kind,
  value,
  measuredAt: '2026-01-01T12:00:00.000Z',
});

const thresholds: Threshold[] = [
  { kind: 'temperature', min: 10, max: 30 },
  { kind: 'humidity', max: 80 },
];

describe('evaluateThreshold', () => {
  it('is ok inside the range', () => {
    expect(evaluateThreshold(reading('temperature', 22), thresholds)).toEqual({ level: 'ok' });
  });

  it('treats the bounds as inclusive', () => {
    expect(evaluateThreshold(reading('temperature', 10), thresholds).level).toBe('ok');
    expect(evaluateThreshold(reading('temperature', 30), thresholds).level).toBe('ok');
  });

  it('flags values below the minimum', () => {
    expect(evaluateThreshold(reading('temperature', 9.9), thresholds)).toEqual({
      level: 'below',
      limit: 10,
    });
  });

  it('flags values above the maximum', () => {
    expect(evaluateThreshold(reading('temperature', 30.1), thresholds)).toEqual({
      level: 'above',
      limit: 30,
    });
  });

  it('ignores a missing bound', () => {
    expect(evaluateThreshold(reading('humidity', -5), thresholds).level).toBe('ok');
    expect(evaluateThreshold(reading('humidity', 81), thresholds).level).toBe('above');
  });

  it('is ok when the kind has no threshold', () => {
    expect(evaluateThreshold(reading('door', 1), thresholds)).toEqual({ level: 'ok' });
  });
});
