import { readFileSync } from 'node:fs';
import mqtt from 'mqtt';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createServices } from './container.js';
import { createPrismaClient, databaseHealthCheck } from './infra/database.js';
import { mqttHealthCheck } from './infra/mqtt.js';
import { ReadingIngestor } from './modules/ingestion/reading-ingestor.js';

const config = loadConfig();
const { version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as { version: string };

const prisma = createPrismaClient(config.databaseUrl);
const services = await createServices(prisma);
// `connect` (not `connectAsync`) so the API starts even if the broker is down;
// mqtt.js keeps reconnecting and /health/ready reports it meanwhile.
const mqttClient = mqtt.connect(config.mqttUrl, { clientId: `api-${process.pid}` });

const app = await buildApp({
  logLevel: config.logLevel,
  version,
  healthChecks: [databaseHealthCheck(prisma), mqttHealthCheck(mqttClient)],
  services,
});

mqttClient.on('connect', () => app.log.info('connected to broker'));
// Expected while the broker is down (mqtt.js keeps retrying), so a short warning is enough.
mqttClient.on('error', (error) => app.log.warn({ reason: error.message }, 'mqtt connection error'));
mqttClient.on('offline', () => app.log.warn('broker offline, reconnecting'));

const ingestor = new ReadingIngestor(
  mqttClient,
  services.readings,
  app.log.child({ module: 'ingestion' }),
  {
    // New readings go to WebSocket clients, then through the alert rules.
    onStored: async (readings) => {
      for (const reading of readings) services.bus.publish({ type: 'reading', data: reading });
      await services.alerts.process(readings);
    },
  },
);

app.addHook('onClose', async () => {
  await ingestor.stop();
  app.log.info({ stats: ingestor.stats }, 'ingestion stopped');
  await mqttClient.endAsync();
  await prisma.$disconnect();
});

const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'shutting down');
  await app.close();
  process.exit(0);
};
process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

try {
  await ingestor.start();
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.fatal({ err: error }, 'could not start');
  process.exit(1);
}
