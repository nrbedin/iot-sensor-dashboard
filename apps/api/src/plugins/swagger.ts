import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import type { FastifyInstance } from 'fastify';

/** OpenAPI document at `/docs/json` and Swagger UI at `/docs`. */
export async function registerSwagger(app: FastifyInstance, version: string): Promise<void> {
  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'IoT Sensor Dashboard API',
        description:
          'Readings from simulated IoT sensors (a greenhouse and a server room). Portfolio project with fictional data.',
        version,
        license: { name: 'MIT', url: 'https://opensource.org/licenses/MIT' },
      },
      tags: [
        { name: 'health', description: 'Liveness and readiness probes' },
        { name: 'sensors', description: 'Sensor catalog' },
      ],
    },
    // Name shared schemas after their $id (e.g. ErrorResponse) instead of def-0, def-1...
    refResolver: {
      buildLocalReference: (json, _baseUri, _fragment, i) =>
        typeof json.$id === 'string' ? json.$id : `def-${i}`,
    },
  });
  await app.register(swaggerUi, { routePrefix: '/docs' });
}
