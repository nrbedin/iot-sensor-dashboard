import type { Reading } from '@iot/shared';
import type { PrismaClient } from '../../infra/database.js';

export interface ReadingRepository {
  /**
   * Stores readings and registers their devices. Readings already stored
   * (same device, kind and timestamp) are skipped.
   * @returns how many readings were actually inserted
   */
  saveMany(readings: readonly Reading[]): Promise<number>;
}

export class PrismaReadingRepository implements ReadingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async saveMany(readings: readonly Reading[]): Promise<number> {
    if (readings.length === 0) return 0;

    // Latest measurement per device in this batch.
    const lastSeen = new Map<string, Date>();
    for (const { deviceId, measuredAt } of readings) {
      const at = new Date(measuredAt);
      const current = lastSeen.get(deviceId);
      if (!current || at > current) lastSeen.set(deviceId, at);
    }

    return this.prisma.$transaction(async (tx) => {
      for (const [deviceId, at] of lastSeen) {
        // Upsert that never moves last_seen_at backwards (readings may arrive out of order).
        await tx.$executeRaw`
          INSERT INTO devices (id, last_seen_at) VALUES (${deviceId}, ${at})
          ON CONFLICT (id) DO UPDATE
            SET last_seen_at = GREATEST(devices.last_seen_at, EXCLUDED.last_seen_at)`;
      }
      const { count } = await tx.reading.createMany({
        data: readings.map((r) => ({
          deviceId: r.deviceId,
          kind: r.kind,
          value: r.value,
          measuredAt: new Date(r.measuredAt),
        })),
        skipDuplicates: true,
      });
      return count;
    });
  }
}
