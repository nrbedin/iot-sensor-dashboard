import { Type, type Static } from '@fastify/type-provider-typebox';
import { SENSOR_KINDS } from '@iot/shared';

/** Body of every error response. */
export const ErrorResponse = Type.Object(
  {
    statusCode: Type.Integer({ examples: [400] }),
    error: Type.String({ examples: ['Bad Request'] }),
    message: Type.String({ examples: ['querystring/limit must be <= 1000'] }),
  },
  { $id: 'ErrorResponse', description: 'Error returned by any endpoint' },
);

export type ErrorResponse = Static<typeof ErrorResponse>;

/** Reference to `ErrorResponse`, for the error statuses a route documents. */
export const ErrorRef = Type.Ref('ErrorResponse');

/** One of the sensor kinds defined in `@iot/shared`. */
export const SensorKind = Type.Enum(SENSOR_KINDS, { examples: ['temperature'] });

export const DeviceId = Type.String({
  pattern: '^[a-z0-9][a-z0-9-]{0,62}$',
  examples: ['greenhouse-01'],
});

export const DateTime = Type.String({
  format: 'date-time',
  examples: ['2026-01-01T12:00:00.000Z'],
});

export const Reading = Type.Object(
  {
    deviceId: DeviceId,
    kind: SensorKind,
    value: Type.Number({ examples: [24.3] }),
    measuredAt: DateTime,
  },
  { $id: 'Reading' },
);

export const ReadingRef = Type.Ref('Reading');
