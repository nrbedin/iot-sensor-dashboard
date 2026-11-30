export interface ApiConfig {
  host: string;
  port: number;
  logLevel: string;
  databaseUrl: string;
  mqttUrl: string;
}

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'];

/** The database started by `npm run db`. */
export const LOCAL_DATABASE_URL = 'postgresql://iot:iot@localhost:54329/iot';

/** Reads the API settings from environment variables, with defaults for local use. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  const rawPort = env.PORT ?? '3000';
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 0 || port > 65_535) {
    throw new Error(`PORT must be an integer between 0 and 65535, got "${rawPort}"`);
  }
  const logLevel = env.LOG_LEVEL ?? 'info';
  if (!LOG_LEVELS.includes(logLevel)) {
    throw new Error(`LOG_LEVEL must be one of ${LOG_LEVELS.join(', ')}, got "${logLevel}"`);
  }
  return {
    host: env.HOST ?? '0.0.0.0',
    port,
    logLevel,
    databaseUrl: env.DATABASE_URL ?? LOCAL_DATABASE_URL,
    mqttUrl: env.MQTT_URL ?? 'mqtt://localhost:1883',
  };
}
