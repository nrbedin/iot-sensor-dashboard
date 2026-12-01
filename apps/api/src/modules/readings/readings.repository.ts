import type { DeviceSummary, LatestValue, Reading, SensorKind, SeriesPoint } from '@iot/shared';
import type { PrismaClient } from '../../infra/database.js';
import { definedOnly } from '../../infra/defined-only.js';

export interface ReadingRepository {
  /**
   * Stores readings and registers their devices. Readings already stored
   * (same device, kind and timestamp) are skipped.
   * @returns the readings that were actually inserted
   */
  saveMany(readings: readonly Reading[]): Promise<Reading[]>;
}

export interface ReadingFilter {
  deviceId?: string | undefined;
  kind?: SensorKind | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
}

export interface SeriesFilter {
  deviceId: string;
  kind: SensorKind;
  from: Date;
  to: Date;
  bucketSeconds: number;
}

const toReading = (row: {
  deviceId: string;
  kind: SensorKind;
  value: number;
  measuredAt: Date;
}): Reading => ({
  deviceId: row.deviceId,
  kind: row.kind,
  value: row.value,
  measuredAt: row.measuredAt.toISOString(),
});

export class PrismaReadingRepository implements ReadingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async saveMany(readings: readonly Reading[]): Promise<Reading[]> {
    if (readings.length === 0) return [];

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
      const inserted = await tx.reading.createManyAndReturn({
        data: readings.map((r) => ({
          deviceId: r.deviceId,
          kind: r.kind,
          value: r.value,
          measuredAt: new Date(r.measuredAt),
        })),
        skipDuplicates: true,
      });
      return inserted.map(toReading);
    });
  }

  /** The newest `limit` readings matching the filter, oldest first (ready to plot). */
  async list(filter: ReadingFilter, limit: number): Promise<Reading[]> {
    const rows = await this.prisma.reading.findMany({
      where: {
        ...definedOnly({ deviceId: filter.deviceId, kind: filter.kind }),
        measuredAt: definedOnly({ gte: filter.from, lte: filter.to }),
      },
      orderBy: { measuredAt: 'desc' },
      take: limit,
    });
    return rows.reverse().map(toReading);
  }

  /** Average, min, max and count per time bucket (PostgreSQL `date_bin`). */
  async series(filter: SeriesFilter): Promise<SeriesPoint[]> {
    const rows = await this.prisma.$queryRaw<
      { bucket: Date; avg: number; min: number; max: number; count: number }[]
    >`
      SELECT date_bin(make_interval(secs => ${filter.bucketSeconds}), measured_at, TIMESTAMPTZ 'epoch') AS bucket,
             avg(value)::float8 AS avg, min(value) AS min, max(value) AS max, count(*)::int AS count
      FROM readings
      WHERE device_id = ${filter.deviceId}
        AND kind = ${filter.kind}::"SensorKind"
        AND measured_at >= ${filter.from} AND measured_at <= ${filter.to}
      GROUP BY bucket
      ORDER BY bucket`;
    return rows.map((r) => ({
      bucket: r.bucket.toISOString(),
      avg: Math.round(r.avg * 100) / 100,
      min: r.min,
      max: r.max,
      count: r.count,
    }));
  }

  /** Every device with its most recent reading per kind. */
  async devices(): Promise<DeviceSummary[]> {
    const [devices, latest] = await Promise.all([
      this.prisma.device.findMany({ orderBy: { id: 'asc' } }),
      this.prisma.$queryRaw<
        { device_id: string; kind: SensorKind; value: number; measured_at: Date }[]
      >`
        SELECT DISTINCT ON (device_id, kind) device_id, kind::text AS kind, value, measured_at
        FROM readings
        ORDER BY device_id, kind, measured_at DESC`,
    ]);
    const byDevice = new Map<string, Partial<Record<SensorKind, LatestValue>>>();
    for (const row of latest) {
      const entry = byDevice.get(row.device_id) ?? {};
      entry[row.kind] = { value: row.value, measuredAt: row.measured_at.toISOString() };
      byDevice.set(row.device_id, entry);
    }
    return devices.map((d) => ({
      id: d.id,
      firstSeenAt: d.firstSeenAt.toISOString(),
      lastSeenAt: d.lastSeenAt.toISOString(),
      latest: byDevice.get(d.id) ?? {},
    }));
  }
}
