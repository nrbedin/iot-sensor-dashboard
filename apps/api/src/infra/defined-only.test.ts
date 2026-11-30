import { expect, it } from 'vitest';
import { definedOnly } from './defined-only.js';

it('drops undefined values and keeps falsy ones', () => {
  expect(definedOnly({ a: 1, b: undefined, c: null, d: 0, e: '' })).toEqual({
    a: 1,
    c: null,
    d: 0,
    e: '',
  });
});
