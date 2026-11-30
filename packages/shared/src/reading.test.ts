import { describe, expect, it } from 'vitest';
import { decodeReading, parseReading } from './reading.js';

const valid = {
  deviceId: 'greenhouse-01',
  kind: 'temperature',
  value: 23.4,
  measuredAt: '2026-01-01T12:00:00.000Z',
};

describe('parseReading', () => {
  it('accepts a valid reading', () => {
    expect(parseReading(valid)).toEqual({ ok: true, value: valid });
  });

  it('drops unknown fields', () => {
    const result = parseReading({ ...valid, extra: true });
    expect(result).toEqual({ ok: true, value: valid });
  });

  it.each([
    [null, 'reading must be an object'],
    ['text', 'reading must be an object'],
    [{ ...valid, deviceId: 'Bad Id' }, 'invalid deviceId'],
    [{ ...valid, kind: 'pressure' }, 'invalid kind'],
    [{ ...valid, value: '23' }, 'value must be a finite number'],
    [{ ...valid, value: Number.NaN }, 'value must be a finite number'],
    [{ ...valid, kind: 'door', value: 0.5 }, 'door value must be 0 or 1'],
    [{ ...valid, measuredAt: '2026-01-01' }, 'measuredAt must be an ISO 8601 UTC timestamp'],
    [
      { ...valid, measuredAt: '2026-13-45T99:00:00Z' },
      'measuredAt must be an ISO 8601 UTC timestamp',
    ],
  ])('rejects %j', (input, error) => {
    expect(parseReading(input)).toEqual({ ok: false, error });
  });
});

describe('decodeReading', () => {
  it('decodes a JSON buffer', () => {
    const payload = new TextEncoder().encode(JSON.stringify(valid));
    expect(decodeReading(payload)).toEqual({ ok: true, value: valid });
  });

  it('rejects invalid JSON', () => {
    expect(decodeReading('{oops')).toEqual({ ok: false, error: 'payload is not valid JSON' });
  });
});
