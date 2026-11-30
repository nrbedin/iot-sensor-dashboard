import { Type, type FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { SENSOR_KINDS, SENSOR_UNITS } from '@iot/shared';
import { ErrorRef, SensorKind } from '../../schemas.js';

const SensorKindsResponse = Type.Array(
  Type.Object({
    kind: SensorKind,
    unit: Type.String(),
  }),
  { examples: [[{ kind: 'temperature', unit: '°C' }]] },
);

export const sensorRoutes: FastifyPluginAsyncTypebox = async (app) => {
  app.get(
    '/sensor-kinds',
    {
      schema: {
        tags: ['sensors'],
        summary: 'List sensor kinds',
        description: 'Kinds of sensor the devices report, with their units.',
        response: { 200: SensorKindsResponse, 500: ErrorRef },
      },
    },
    async () => SENSOR_KINDS.map((kind) => ({ kind, unit: SENSOR_UNITS[kind] })),
  );
};
