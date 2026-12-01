import { Type, type FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { DateTime, DeviceId, ErrorRef, SensorKind } from '../../schemas.js';
import type { AlertRepository } from './alerts.repository.js';
import type { AlertService } from './alerts.service.js';

// Null first: the response serializer tries the options in order and would turn null into 0.
const Bound = Type.Union([Type.Null(), Type.Number()]);

const Threshold = Type.Object({ kind: SensorKind, min: Bound, max: Bound });

const Alert = Type.Object({
  id: Type.String({ examples: ['42'] }),
  deviceId: DeviceId,
  kind: SensorKind,
  level: Type.Union([Type.Literal('below'), Type.Literal('above')]),
  limit: Type.Number(),
  value: Type.Number(),
  startedAt: DateTime,
  endedAt: Type.Union([DateTime, Type.Null()]),
});

export const alertRoutes: FastifyPluginAsyncTypebox<{
  repository: AlertRepository;
  service: AlertService;
}> = async (app, { repository, service }) => {
  app.get(
    '/alerts',
    {
      schema: {
        tags: ['alerts'],
        summary: 'List alerts',
        description:
          'Newest first. An alert is open (`endedAt: null`) while the sensor stays outside its threshold.',
        querystring: Type.Object({
          active: Type.Optional(
            Type.Boolean({ description: 'Only open (true) or closed (false)' }),
          ),
          deviceId: Type.Optional(DeviceId),
          kind: Type.Optional(SensorKind),
          limit: Type.Integer({ minimum: 1, maximum: 1000, default: 100 }),
        }),
        response: { 200: Type.Array(Alert), 400: ErrorRef },
      },
    },
    async (request) => {
      const { limit, ...filter } = request.query;
      return repository.list(filter, limit);
    },
  );

  app.get(
    '/thresholds',
    {
      schema: {
        tags: ['alerts'],
        summary: 'List thresholds',
        description: 'Acceptable range per sensor kind. `null` means no bound on that side.',
        response: { 200: Type.Array(Threshold) },
      },
    },
    async () => service.thresholds(),
  );

  app.put(
    '/thresholds/:kind',
    {
      schema: {
        tags: ['alerts'],
        summary: 'Change a threshold',
        description: 'Takes effect on the next reading of that kind.',
        params: Type.Object({ kind: SensorKind }),
        body: Type.Object({ min: Bound, max: Bound }, { examples: [{ min: 10, max: 28 }] }),
        response: { 200: Threshold, 400: ErrorRef },
      },
    },
    async (request) => service.updateThreshold({ kind: request.params.kind, ...request.body }),
  );
};
