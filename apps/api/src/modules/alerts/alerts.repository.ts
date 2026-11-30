import type { AlertDto, SensorKind, ThresholdDto } from '@iot/shared';
import type { PrismaClient } from '../../infra/database.js';
import { definedOnly } from '../../infra/defined-only.js';

interface AlertRow {
  id: bigint;
  deviceId: string;
  kind: SensorKind;
  level: 'below' | 'above';
  limit: number;
  value: number;
  startedAt: Date;
  endedAt: Date | null;
}

const toAlert = (row: AlertRow): AlertDto => ({
  id: row.id.toString(),
  deviceId: row.deviceId,
  kind: row.kind,
  level: row.level,
  limit: row.limit,
  value: row.value,
  startedAt: row.startedAt.toISOString(),
  endedAt: row.endedAt?.toISOString() ?? null,
});

export interface AlertFilter {
  active?: boolean | undefined;
  deviceId?: string | undefined;
  kind?: SensorKind | undefined;
}

export interface NewAlert {
  deviceId: string;
  kind: SensorKind;
  level: 'below' | 'above';
  limit: number;
  value: number;
  startedAt: string;
}

export class AlertRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async open(alert: NewAlert): Promise<AlertDto> {
    const row = await this.prisma.alert.create({
      data: { ...alert, startedAt: new Date(alert.startedAt) },
    });
    return toAlert(row);
  }

  async close(id: string, endedAt: string): Promise<AlertDto> {
    const row = await this.prisma.alert.update({
      where: { id: BigInt(id) },
      data: { endedAt: new Date(endedAt) },
    });
    return toAlert(row);
  }

  /** Newest first. */
  async list(filter: AlertFilter, limit: number): Promise<AlertDto[]> {
    const rows = await this.prisma.alert.findMany({
      where: {
        ...definedOnly({ deviceId: filter.deviceId, kind: filter.kind }),
        ...(filter.active !== undefined && { endedAt: filter.active ? null : { not: null } }),
      },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return rows.map(toAlert);
  }

  async thresholds(): Promise<ThresholdDto[]> {
    const rows = await this.prisma.threshold.findMany({ orderBy: { kind: 'asc' } });
    return rows.map(({ kind, min, max }) => ({ kind, min, max }));
  }

  async saveThreshold({ kind, min, max }: ThresholdDto): Promise<ThresholdDto> {
    const row = await this.prisma.threshold.upsert({
      where: { kind },
      create: { kind, min, max },
      update: { min, max },
    });
    return { kind: row.kind, min: row.min, max: row.max };
  }
}
