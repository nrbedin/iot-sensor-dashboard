import { describe, expect, it } from 'vitest';
import { isDeviceId, parseReadingTopic, READINGS_TOPIC_FILTER, readingTopic } from './topics.js';

describe('readingTopic', () => {
  it('builds sensors/{deviceId}/{kind}', () => {
    expect(readingTopic('greenhouse-01', 'humidity')).toBe('sensors/greenhouse-01/humidity');
  });

  it('rejects device ids that would break the topic', () => {
    expect(() => readingTopic('a/b', 'door')).toThrow('Invalid device id');
    expect(() => readingTopic('+', 'door')).toThrow();
  });
});

describe('parseReadingTopic', () => {
  it('round-trips readingTopic', () => {
    expect(parseReadingTopic(readingTopic('server-room-01', 'temperature'))).toEqual({
      deviceId: 'server-room-01',
      kind: 'temperature',
    });
  });

  it.each([
    'sensors/greenhouse-01',
    'sensors/greenhouse-01/pressure',
    'sensors/greenhouse-01/door/extra',
    'other/greenhouse-01/door',
    'sensors/Greenhouse/door',
    '',
  ])('returns null for %j', (topic) => {
    expect(parseReadingTopic(topic)).toBeNull();
  });
});

describe('isDeviceId', () => {
  it('accepts lowercase slugs', () => {
    expect(isDeviceId('greenhouse-01')).toBe(true);
  });

  it.each(['', '-a', 'A', 'a b', 'a/b', 'a'.repeat(64), 1])('rejects %j', (value) => {
    expect(isDeviceId(value)).toBe(false);
  });
});

it('exposes a filter matching every reading topic', () => {
  expect(READINGS_TOPIC_FILTER).toBe('sensors/+/+');
});
