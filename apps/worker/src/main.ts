import { connectAsync } from 'mqtt';
import { pino } from 'pino';
import { loadConfig } from './config.js';
import { DEFAULT_DEVICES } from './devices.js';
import { publishReadings } from './publisher.js';
import { seededRandom } from './random.js';
import { Simulation } from './simulation.js';

const config = loadConfig();
// `base` replaces pino's default pid/hostname fields, so logs do not leak the machine name.
const logger = pino({ base: { service: 'worker' }, level: config.logLevel });

const seed = config.seed ?? Math.floor(Math.random() * 2 ** 32);
const simulation = new Simulation(DEFAULT_DEVICES, seededRandom(seed));

logger.info({ mqttUrl: config.mqttUrl, intervalMs: config.intervalMs, seed }, 'starting');
const client = await connectAsync(config.mqttUrl, { clientId: `worker-${process.pid}` });
client.on('error', (error) => logger.error({ err: error }, 'mqtt error'));
client.on('reconnect', () => logger.warn('mqtt reconnecting'));
logger.info('connected to broker');

const timer = setInterval(() => {
  const readings = simulation.tick(new Date());
  publishReadings(client, readings)
    .then(() => logger.debug({ count: readings.length }, 'published readings'))
    .catch((error: unknown) => logger.error({ err: error }, 'publish failed'));
}, config.intervalMs);

const shutdown = async (signal: string) => {
  logger.info({ signal }, 'shutting down');
  clearInterval(timer);
  await client.endAsync();
  process.exit(0);
};
process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
