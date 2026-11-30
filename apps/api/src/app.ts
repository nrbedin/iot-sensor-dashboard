import { randomUUID } from 'node:crypto';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import Fastify, { type FastifyInstance } from 'fastify';
import { healthRoutes } from './modules/health/health.routes.js';
import { HealthService, type HealthCheck } from './modules/health/health.service.js';
import { sensorRoutes } from './modules/sensors/sensors.routes.js';
import { registerErrorHandlers } from './plugins/errors.js';
import { registerSwagger } from './plugins/swagger.js';
import { ErrorResponse } from './schemas.js';

export interface AppOptions {
  logLevel?: string;
  /** Dependencies checked by `/health/ready`. */
  healthChecks?: readonly HealthCheck[];
  version?: string;
}

const REQUEST_ID_HEADER = 'x-request-id';

/** Builds the Fastify app without listening, so tests can use `app.inject`. */
export async function buildApp(options: AppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: options.logLevel ?? 'info',
      // Replaces pino's default pid/hostname fields, so logs do not leak the machine name.
      base: { service: 'api' },
      redact: ['req.headers.authorization', 'req.headers.cookie'],
    },
    requestIdHeader: REQUEST_ID_HEADER,
    genReqId: () => randomUUID(),
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Echo the request id so clients can correlate their call with the server logs.
  app.addHook('onSend', async (request, reply) => {
    reply.header(REQUEST_ID_HEADER, request.id);
  });

  app.addSchema(ErrorResponse);
  registerErrorHandlers(app);
  await registerSwagger(app, options.version ?? '0.0.0');

  await app.register(healthRoutes, { service: new HealthService(options.healthChecks ?? []) });
  await app.register(sensorRoutes, { prefix: '/v1' });

  return app;
}
