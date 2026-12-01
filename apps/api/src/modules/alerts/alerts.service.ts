import {
  evaluateThreshold,
  SENSOR_KINDS,
  type AlertDto,
  type Reading,
  type ThresholdDto,
} from '@iot/shared';
import type { EventBus } from '../../events.js';
import { decideAlert } from './alert-rules.js';
import type { AlertRepository } from './alerts.repository.js';

const key = (deviceId: string, kind: string) => `${deviceId}/${kind}`;

export class InvalidThresholdError extends Error {
  readonly statusCode = 400;
}

/**
 * Turns readings into alerts. Keeps the thresholds and the open alerts in
 * memory (loaded by `init`), so checking a reading costs no query unless an
 * alert opens or closes. Assumes a single API instance.
 */
export class AlertService {
  private thresholdList: ThresholdDto[] = [];
  private readonly open = new Map<string, AlertDto>();
  /** Timestamp of the last reading checked per sensor, to ignore late arrivals. */
  private readonly lastChecked = new Map<string, number>();

  constructor(
    private readonly repository: AlertRepository,
    private readonly bus: EventBus,
  ) {}

  async init(): Promise<void> {
    this.thresholdList = await this.repository.thresholds();
    this.open.clear();
    for (const alert of await this.repository.list({ active: true }, 10_000)) {
      this.open.set(key(alert.deviceId, alert.kind), alert);
    }
  }

  thresholds(): ThresholdDto[] {
    return [...this.thresholdList];
  }

  async updateThreshold(threshold: ThresholdDto): Promise<ThresholdDto> {
    if (threshold.min !== null && threshold.max !== null && threshold.min > threshold.max) {
      throw new InvalidThresholdError('min must be less than or equal to max');
    }
    const saved = await this.repository.saveThreshold(threshold);
    this.thresholdList = [...this.thresholdList.filter((t) => t.kind !== saved.kind), saved].sort(
      (a, b) => SENSOR_KINDS.indexOf(a.kind) - SENSOR_KINDS.indexOf(b.kind),
    );
    return saved;
  }

  /** Checks readings in time order and opens or closes alerts as needed. */
  async process(readings: readonly Reading[]): Promise<void> {
    const sorted = [...readings].sort(
      (a, b) => Date.parse(a.measuredAt) - Date.parse(b.measuredAt),
    );
    for (const reading of sorted) {
      const sensor = key(reading.deviceId, reading.kind);
      const at = Date.parse(reading.measuredAt);
      const last = this.lastChecked.get(sensor);
      if (last !== undefined && at <= last) continue;
      this.lastChecked.set(sensor, at);

      const result = evaluateThreshold(
        reading,
        this.thresholdList.map(({ kind, min, max }) => ({
          kind,
          ...(min !== null && { min }),
          ...(max !== null && { max }),
        })),
      );
      const current = this.open.get(sensor);
      const action = decideAlert(current?.level, result);

      if ((action === 'close' || action === 'switch') && current) {
        const closed = await this.repository.close(current.id, reading.measuredAt);
        this.open.delete(sensor);
        this.bus.publish({ type: 'alert.closed', data: closed });
      }
      if ((action === 'open' || action === 'switch') && result.level !== 'ok') {
        const opened = await this.repository.open({
          deviceId: reading.deviceId,
          kind: reading.kind,
          level: result.level,
          limit: result.limit ?? 0,
          value: reading.value,
          startedAt: reading.measuredAt,
        });
        this.open.set(sensor, opened);
        this.bus.publish({ type: 'alert.opened', data: opened });
      }
    }
  }
}
