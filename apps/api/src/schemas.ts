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
