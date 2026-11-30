import type { FastifyError, FastifyInstance } from 'fastify';
import { STATUS_CODES } from 'node:http';
import type { ErrorResponse } from '../schemas.js';

const body = (statusCode: number, message: string): ErrorResponse => ({
  statusCode,
  error: STATUS_CODES[statusCode] ?? 'Error',
  message,
});

/**
 * Gives every error the same JSON shape. Client errors keep their message;
 * server errors are logged and hidden behind a generic message.
 */
export function registerErrorHandlers(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError, request, reply) => {
    const statusCode = error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;
    if (statusCode >= 500) {
      request.log.error({ err: error }, 'request failed');
      return reply.status(statusCode).send(body(statusCode, 'Something went wrong'));
    }
    return reply.status(statusCode).send(body(statusCode, error.message));
  });

  app.setNotFoundHandler((request, reply) =>
    reply.status(404).send(body(404, `Route ${request.method} ${request.url} not found`)),
  );
}
