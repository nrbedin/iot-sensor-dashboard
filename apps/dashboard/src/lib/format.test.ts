import { describe, expect, it } from 'vitest';
import { deviceLabel, formatAgo, formatDuration, formatTime, formatValue } from './format';

describe('formatValue', () => {
  it('formats each kind with its unit, Brazilian style', () => {
    expect(formatValue('temperature', 24.34)).toBe('24,3 °C');
    expect(formatValue('humidity', 70)).toBe('70 %');
    expect(formatValue('door', 1)).toBe('Aberta');
    expect(formatValue('door', 0)).toBe('Fechada');
  });
});

describe('formatAgo', () => {
  const now = Date.parse('2026-01-01T12:00:00Z');
  it.each([
    ['2026-01-01T11:59:58Z', 'agora'],
    ['2026-01-01T11:59:48Z', 'há 12 s'],
    ['2026-01-01T11:57:00Z', 'há 3 min'],
    ['2026-01-01T09:30:00Z', 'há 2 h'],
    ['2026-01-01T12:00:05Z', 'agora'],
  ])('%s → %s', (iso, text) => {
    expect(formatAgo(iso, now)).toBe(text);
  });
});

describe('formatDuration', () => {
  it.each([
    ['2026-01-01T12:00:00Z', '2026-01-01T12:00:45Z', '45 s'],
    ['2026-01-01T12:00:00Z', '2026-01-01T12:03:10Z', '3 min'],
    ['2026-01-01T12:00:00Z', '2026-01-01T13:05:00Z', '1 h 05 min'],
  ])('%s to %s → %s', (from, to, text) => {
    expect(formatDuration(from, to)).toBe(text);
  });
});

it('formats a time as HH:MM:SS', () => {
  expect(formatTime('2026-01-01T12:34:56Z')).toMatch(/^\d{2}:\d{2}:\d{2}$/);
});

it('names known devices and falls back to the id', () => {
  expect(deviceLabel('greenhouse-01')).toBe('Estufa');
  expect(deviceLabel('lab-07')).toBe('lab-07');
});
