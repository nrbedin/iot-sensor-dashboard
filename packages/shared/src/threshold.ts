import type { Reading, SensorKind } from './sensor.js';

/** Inclusive acceptable range for a sensor kind. Either bound may be omitted. */
export interface Threshold {
  kind: SensorKind;
  min?: number;
  max?: number;
}

export type AlertLevel = 'ok' | 'below' | 'above';

export interface ThresholdResult {
  level: AlertLevel;
  /** The bound that was crossed, when the level is not `ok`. */
  limit?: number;
}

/**
 * Checks a reading against the threshold for its kind.
 * Readings whose kind has no threshold are always `ok`.
 */
export function evaluateThreshold(
  reading: Reading,
  thresholds: readonly Threshold[],
): ThresholdResult {
  const threshold = thresholds.find((t) => t.kind === reading.kind);
  if (!threshold) return { level: 'ok' };

  if (threshold.min !== undefined && reading.value < threshold.min) {
    return { level: 'below', limit: threshold.min };
  }
  if (threshold.max !== undefined && reading.value > threshold.max) {
    return { level: 'above', limit: threshold.max };
  }
  return { level: 'ok' };
}
