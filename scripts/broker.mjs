#!/usr/bin/env node
// Minimal MQTT broker for local development (aedes, in-process).
// Mosquitto replaces it in docker compose (step 7).
//
//   npm run broker        listens on mqtt://localhost:1883 (override with MQTT_PORT)

import { createServer } from 'node:net';
import { Aedes } from 'aedes';

const port = Number(process.env.MQTT_PORT ?? 1883);
const broker = await Aedes.createBroker();
const server = createServer(broker.handle);

broker.on('client', (client) => console.log(`client connected: ${client.id}`));
broker.on('clientDisconnect', (client) => console.log(`client disconnected: ${client.id}`));

server.once('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? `Port ${port} is already in use. Is \`npm run broker\` or \`npm run dev:all\` already running?`
      : error.message,
  );
  process.exit(1);
});
server.listen(port, () => console.log(`MQTT broker on mqtt://localhost:${port} (Ctrl+C stops it)`));

const stop = () => {
  broker.close(() => server.close(() => process.exit(0)));
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
