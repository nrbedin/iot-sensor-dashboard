import { describe, expect, it } from 'vitest';
import { isSensorKind, SENSOR_KINDS, SENSOR_UNITS } from './sensor.js';

describe('isSensorKind', () => {
  it.each(SENSOR_KINDS)('accepts %s', (kind) => {
    expect(isSensorKind(kind)).toBe(true);
  });

  it.each(['pressure', '', 'Temperature', 42, null, undefined])('rejects %j', (value) => {
    expect(isSensorKind(value)).toBe(false);
  });
});

describe('SENSOR_UNITS', () => {
  it('has a unit for every kind', () => {
    for (const kind of SENSOR_KINDS) {
      expect(SENSOR_UNITS[kind]).toBeTruthy();
    }
  });
});
