import { Type, type FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { DateTime, DeviceId, ErrorRef, ReadingRef, SensorKind } from '../../schemas.js';
import type { PrismaReadingRepository } from './readings.repository.js';

const MAX_BUCKETS = 5000;

class BadRequestError extends Error {
  readonly statusCode = 400;
}

function range(from: string | undefined, to: string | undefined, defaultSpanMs: number) {
  const end = to ? new Date(to) : new Date();
  const start = from ? new Date(from) : new Date(end.getTime() - defaultSpanMs);
  if (start > end) throw new BadRequestError('from must be before to');
  return { start, end };
}

export const readingRoutes: FastifyPluginAsyncTypebox<{
  repository: PrismaReadingRepository;
}> = async (app, { repository }) => {
  app.get(
    '/readings',
    {
      schema: {
        tags: ['readings'],
        summary: 'List readings',
        description:
          'The newest `limit` readings that match the filters, returned oldest first so they can be plotted as is.',
        querystring: Type.Object({
          deviceId: Type.Optional(DeviceId),
          kind: Type.Optional(SensorKind),
          from: Type.Optional(DateTime),
          to: Type.Optional(DateTime),
          limit: Type.Integer({ minimum: 1, maximum: 5000, default: 500 }),
        }),
        response: { 200: Type.Array(ReadingRef), 400: ErrorRef },
      },
    },
    async (request) => {
      const { deviceId, kind, from, to, limit } = request.query;
      if (from && to && new Date(from) > new Date(to)) {
        throw new BadRequestError('from must be before to');
      }
      return repository.list(
        {
          deviceId,
          kind,
          from: from ? new Date(from) : undefined,
          to: to ? new Date(to) : undefined,
        },
        limit,
      );
    },
  );

  app.get(
    '/readings/series',
    {
      schema: {
        tags: ['readings'],
        summary: 'Aggregated series',
        description:
          'Average, min, max and count per time bucket for one sensor. Defaults to the last hour in 1-minute buckets.',
        querystring: Type.Object({
          deviceId: DeviceId,
          kind: SensorKind,
          from: Type.Optional(DateTime),
          to: Type.Optional(DateTime),
          bucketSeconds: Type.Integer({ minimum: 1, maximum: 86_400, default: 60 }),
        }),
        response: {
          200: Type.Array(
            Type.Object({
              bucket: DateTime,
              avg: Type.Number(),
              min: Type.Number(),
              max: Type.Number(),
              count: Type.Integer(),
            }),
          ),
          400: ErrorRef,
        },
      },
    },
    async (request) => {
      const { deviceId, kind, from, to, bucketSeconds } = request.query;
      const { start, end } = range(from, to, 60 * 60 * 1000);
      if ((end.getTime() - start.getTime()) / 1000 / bucketSeconds > MAX_BUCKETS) {
        throw new BadRequestError(`the range would produce more than ${MAX_BUCKETS} buckets`);
      }
      return repository.series({ deviceId, kind, from: start, to: end, bucketSeconds });
    },
  );
};
