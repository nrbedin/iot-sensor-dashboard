import { isSensorKind, type SensorKind } from './sensor.js';

/** Root of every reading topic: `sensors/{deviceId}/{kind}`. */
export const READINGS_TOPIC_ROOT = 'sensors';

/** MQTT filter that matches every reading topic. */
export const READINGS_TOPIC_FILTER = `${READINGS_TOPIC_ROOT}/+/+`;

const DEVICE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/;

export function isDeviceId(value: unknown): value is string {
  return typeof value === 'string' && DEVICE_ID_PATTERN.test(value);
}

export function readingTopic(deviceId: string, kind: SensorKind): string {
  if (!isDeviceId(deviceId)) throw new Error(`Invalid device id: ${deviceId}`);
  return `${READINGS_TOPIC_ROOT}/${deviceId}/${kind}`;
}

/** Splits a reading topic into its parts, or returns `null` if it is not one. */
export function parseReadingTopic(topic: string): { deviceId: string; kind: SensorKind } | null {
  const [root, deviceId, kind, ...rest] = topic.split('/');
  if (root !== READINGS_TOPIC_ROOT || rest.length > 0) return null;
  if (!isDeviceId(deviceId) || !isSensorKind(kind)) return null;
  return { deviceId, kind };
}
