import { describe, expect, it } from 'vitest';
import { parseDoorCommand } from './commands.js';

describe('parseDoorCommand', () => {
  it.each(['open', 'closed', 'auto', ' OPEN \n'])('accepts %j', (payload) => {
    expect(parseDoorCommand('simulator/greenhouse-01/door', payload)).toEqual({
      deviceId: 'greenhouse-01',
      state: payload.trim().toLowerCase(),
    });
  });

  it.each([
    ['simulator/greenhouse-01/door', 'ajar'],
    ['simulator/greenhouse-01/window', 'open'],
    ['simulator/Bad Id/door', 'open'],
    ['simulator/greenhouse-01/door/extra', 'open'],
    ['sensors/greenhouse-01/door', 'open'],
  ])('rejects %s with %j', (topic, payload) => {
    expect(parseDoorCommand(topic, payload)).toBeNull();
  });
});
