import { isSensorKind, type Reading } from './sensor.js';
import { isDeviceId } from './topics.js';

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

const ISO_8601_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

/** Validates an untrusted value (e.g. a decoded MQTT payload) as a `Reading`. */
export function parseReading(input: unknown): ParseResult<Reading> {
  if (typeof input !== 'object' || input === null) {
    return { ok: false, error: 'reading must be an object' };
  }
  const { deviceId, kind, value, measuredAt } = input as Record<string, unknown>;

  if (!isDeviceId(deviceId)) return { ok: false, error: 'invalid deviceId' };
  if (!isSensorKind(kind)) return { ok: false, error: 'invalid kind' };
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return { ok: false, error: 'value must be a finite number' };
  }
  if (kind === 'door' && value !== 0 && value !== 1) {
    return { ok: false, error: 'door value must be 0 or 1' };
  }
  if (
    typeof measuredAt !== 'string' ||
    !ISO_8601_UTC.test(measuredAt) ||
    Number.isNaN(Date.parse(measuredAt))
  ) {
    return { ok: false, error: 'measuredAt must be an ISO 8601 UTC timestamp' };
  }
  return { ok: true, value: { deviceId, kind, value, measuredAt } };
}

/** Decodes a JSON payload and validates it as a `Reading`. */
export function decodeReading(payload: string | Uint8Array): ParseResult<Reading> {
  const text = typeof payload === 'string' ? payload : new TextDecoder().decode(payload);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: 'payload is not valid JSON' };
  }
  return parseReading(json);
}
