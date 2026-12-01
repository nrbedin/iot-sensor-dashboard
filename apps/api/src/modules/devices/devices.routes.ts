import { Type, type FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { DateTime, DeviceId } from '../../schemas.js';
import type { PrismaReadingRepository } from '../readings/readings.repository.js';

const Latest = Type.Optional(Type.Object({ value: Type.Number(), measuredAt: DateTime }));

const DeviceSummary = Type.Object({
  id: DeviceId,
  firstSeenAt: DateTime,
  lastSeenAt: DateTime,
  latest: Type.Object({ temperature: Latest, humidity: Latest, door: Latest }),
});

export const deviceRoutes: FastifyPluginAsyncTypebox<{
  repository: PrismaReadingRepository;
}> = async (app, { repository }) => {
  app.get(
    '/devices',
    {
      schema: {
        tags: ['devices'],
        summary: 'List devices',
        description: 'Every device that has sent a reading, with its latest value per sensor.',
        response: { 200: Type.Array(DeviceSummary) },
      },
    },
    async () => repository.devices(),
  );
};
