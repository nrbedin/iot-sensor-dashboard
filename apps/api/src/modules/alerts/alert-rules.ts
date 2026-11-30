import type { ThresholdResult } from '@iot/shared';

export type OpenLevel = 'below' | 'above';

/**
 * What to do with a sensor's alert after a new reading:
 * - `open`: no open alert and the reading is out of range
 * - `close`: an open alert and the reading is back in range
 * - `switch`: out of range on the other side (e.g. from below to above)
 * - `none`: nothing changes
 */
export type AlertAction = 'open' | 'close' | 'switch' | 'none';

export function decideAlert(open: OpenLevel | undefined, result: ThresholdResult): AlertAction {
  if (result.level === 'ok') return open ? 'close' : 'none';
  if (!open) return 'open';
  return open === result.level ? 'none' : 'switch';
}
