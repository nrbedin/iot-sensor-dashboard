import swagger from '@fastify/swagger';
import swaggerUi, { type FastifySwaggerUiOptions } from '@fastify/swagger-ui';
import type { FastifyInstance } from 'fastify';

/** OpenAPI document at `/docs/json` and Swagger UI at `/docs`. */
export async function registerSwagger(app: FastifyInstance, version: string): Promise<void> {
  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'IoT Sensor Dashboard API',
        description: [
          'Readings from simulated IoT sensors (a greenhouse and a server room). Portfolio project by Naiara Bedin, with fictional data.',
          '',
          '**Real time:** open a WebSocket at `/v1/stream` to receive JSON messages',
          '`{ "type": "reading" | "alert.opened" | "alert.closed", "data": ... }`,',
          'where `data` has the same shape as the readings and alerts returned here.',
        ].join('\n'),
        version,
        license: { name: 'MIT', url: 'https://opensource.org/licenses/MIT' },
        contact: { name: 'Naiara Bedin', url: 'https://nrbedin.github.io' },
      },
      externalDocs: {
        description: 'Source code and README',
        url: 'https://github.com/nrbedin/iot-sensor-dashboard',
      },
      tags: [
        { name: 'health', description: 'Liveness and readiness probes' },
        { name: 'sensors', description: 'Sensor catalog' },
        { name: 'devices', description: 'Devices and their latest values' },
        { name: 'readings', description: 'Stored readings and aggregated series' },
        { name: 'alerts', description: 'Thresholds and the alerts they raise' },
      ],
    },
    // Name shared schemas after their $id (e.g. ErrorResponse) instead of def-0, def-1...
    refResolver: {
      buildLocalReference: (json, _baseUri, _fragment, i) =>
        typeof json.$id === 'string' ? json.$id : `def-${i}`,
    },
  });
  const uiOptions = {
    routePrefix: '/docs',
    // null keeps Swagger UI's own logo (the plugin replaces it with Fastify's by default).
    // The plugin's types do not list null, but its code handles it; a test covers it.
    logo: null,
    theme: { title: 'IoT Sensor Dashboard API · Swagger' },
  };
  await app.register(swaggerUi, uiOptions as unknown as FastifySwaggerUiOptions);
}
