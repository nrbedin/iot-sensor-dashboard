import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import type { EventBus } from '../../events.js';

export const streamRoutes: FastifyPluginAsyncTypebox<{ bus: EventBus }> = async (app, { bus }) => {
  app.get(
    '/stream',
    // @fastify/websocket hides WebSocket routes from OpenAPI; the stream is described in
    // the document's description instead (plugins/swagger.ts).
    { websocket: true },
    (socket, request) => {
      const unsubscribe = bus.subscribe((event) => socket.send(JSON.stringify(event)));
      request.log.info('stream client connected');
      socket.on('close', () => {
        unsubscribe();
        request.log.info('stream client disconnected');
      });
    },
  );
};
