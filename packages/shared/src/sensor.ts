/** Kinds of sensors the simulated site exposes. */
export const SENSOR_KINDS = ['temperature', 'humidity', 'door'] as const;

export type SensorKind = (typeof SENSOR_KINDS)[number];

/** Unit for each sensor kind. A door reading is 1 (open) or 0 (closed). */
export const SENSOR_UNITS: Readonly<Record<SensorKind, string>> = {
  temperature: '°C',
  humidity: '%',
  door: 'open',
};

/** A single measurement published by a device. */
export interface Reading {
  /** Device that produced the reading, e.g. `greenhouse-01`. */
  deviceId: string;
  kind: SensorKind;
  value: number;
  /** ISO 8601 timestamp of the measurement. */
  measuredAt: string;
}

export function isSensorKind(value: unknown): value is SensorKind {
  return typeof value === 'string' && (SENSOR_KINDS as readonly string[]).includes(value);
}
