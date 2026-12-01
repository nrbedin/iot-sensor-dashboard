import type { AlertDto, DeviceSummary, Reading } from '@iot/shared';
import { describe, expect, it } from 'vitest';
import { applyAlert, applyReading } from './apply-event';

const device: DeviceSummary = {
  id: 'greenhouse-01',
  firstSeenAt: '2026-01-01T11:00:00.000Z',
  lastSeenAt: '2026-01-01T12:00:00.000Z',
  latest: { temperature: { value: 24, measuredAt: '2026-01-01T12:00:00.000Z' } },
};

const reading = (overrides: Partial<Reading> = {}): Reading => ({
  deviceId: 'greenhouse-01',
  kind: 'temperature',
  value: 25,
  measuredAt: '2026-01-01T12:00:02.000Z',
  ...overrides,
});

describe('applyReading', () => {
  it('updates the latest value and last seen', () => {
    const [updated] = applyReading([device], reading()) ?? [];
    expect(updated?.latest.temperature).toEqual({
      value: 25,
      measuredAt: '2026-01-01T12:00:02.000Z',
    });
    expect(updated?.lastSeenAt).toBe('2026-01-01T12:00:02.000Z');
  });

  it('adds a sensor the device had not reported yet', () => {
    const [updated] = applyReading([device], reading({ kind: 'door', value: 1 })) ?? [];
    expect(updated?.latest.door?.value).toBe(1);
    expect(updated?.latest.temperature?.value).toBe(24);
  });

  it('ignores a reading older than the one shown', () => {
    const list = [device];
    expect(applyReading(list, reading({ measuredAt: '2026-01-01T11:59:00.000Z' }))).toBe(list);
  });

  it('adds a new device, keeping the list sorted', () => {
    const list = applyReading([device], reading({ deviceId: 'attic-01' })) ?? [];
    expect(list.map((d) => d.id)).toEqual(['attic-01', 'greenhouse-01']);
  });

  it('leaves an unloaded list alone', () => {
    expect(applyReading(undefined, reading())).toBeUndefined();
  });
});

describe('applyAlert', () => {
  const alert: AlertDto = {
    id: '1',
    deviceId: 'greenhouse-01',
    kind: 'temperature',
    level: 'above',
    limit: 30,
    value: 31,
    startedAt: '2026-01-01T12:00:00.000Z',
    endedAt: null,
  };

  it('puts opened alerts first', () => {
    const other = { ...alert, id: '2' };
    expect(applyAlert([other], { type: 'alert.opened', data: alert })?.map((a) => a.id)).toEqual([
      '1',
      '2',
    ]);
  });

  it('removes closed alerts', () => {
    const closed = { ...alert, endedAt: '2026-01-01T12:01:00.000Z' };
    expect(applyAlert([alert], { type: 'alert.closed', data: closed })).toEqual([]);
  });

  it('never lists the same alert twice', () => {
    expect(applyAlert([alert], { type: 'alert.opened', data: alert })).toHaveLength(1);
  });
});
