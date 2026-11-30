import { describe, expect, it } from 'vitest';
import { decideAlert } from './alert-rules.js';

describe('decideAlert', () => {
  it.each([
    [undefined, 'ok', 'none'],
    [undefined, 'above', 'open'],
    [undefined, 'below', 'open'],
    ['above', 'above', 'none'],
    ['above', 'ok', 'close'],
    ['above', 'below', 'switch'],
    ['below', 'above', 'switch'],
    ['below', 'below', 'none'],
  ] as const)('open=%s, reading=%s → %s', (open, level, action) => {
    expect(decideAlert(open, { level })).toBe(action);
  });
});
