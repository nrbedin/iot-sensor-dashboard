import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { LivenessResponse, ReadinessResponse } from './health.schemas.js';
import type { HealthService } from './health.service.js';

export const healthRoutes: FastifyPluginAsyncTypebox<{ service: HealthService }> = async (
  app,
  { service },
) => {
  app.get(
    '/health/live',
    {
      schema: {
        tags: ['health'],
        summary: 'Liveness probe',
        description: 'Returns 200 while the process is running. Does not check dependencies.',
        response: { 200: LivenessResponse },
      },
      logLevel: 'warn',
    },
    async () => service.live(),
  );

  app.get(
    '/health/ready',
    {
      schema: {
        tags: ['health'],
        summary: 'Readiness probe',
        description: 'Checks every dependency. Returns 503 if any of them is failing.',
        response: { 200: ReadinessResponse, 503: ReadinessResponse },
      },
      logLevel: 'warn',
    },
    async (_request, reply) => {
      const report = await service.ready();
      return reply.status(report.status === 'ok' ? 200 : 503).send(report);
    },
  );
};
