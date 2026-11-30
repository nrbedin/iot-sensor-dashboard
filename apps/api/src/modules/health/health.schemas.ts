import { Type } from '@fastify/type-provider-typebox';

const Status = Type.Union([Type.Literal('ok'), Type.Literal('error')]);

export const LivenessResponse = Type.Object({
  status: Type.Literal('ok'),
  uptimeSeconds: Type.Integer({ minimum: 0, examples: [3600] }),
});

export const ReadinessResponse = Type.Object({
  status: Status,
  checks: Type.Record(
    Type.String(),
    Type.Object({
      status: Status,
      durationMs: Type.Integer({ minimum: 0 }),
      error: Type.Optional(Type.String()),
    }),
    { examples: [{ database: { status: 'ok', durationMs: 3 } }] },
  ),
});
