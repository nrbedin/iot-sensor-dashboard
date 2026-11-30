export interface WorkerConfig {
  mqttUrl: string;
  intervalMs: number;
  /** Fixed seed for reproducible runs; random when not set. */
  seed: number | undefined;
  logLevel: string;
}

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'];

function parseInteger(name: string, raw: string, min: number): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min) {
    throw new Error(`${name} must be an integer >= ${min}, got "${raw}"`);
  }
  return value;
}

/** Reads the worker settings from environment variables, with defaults for local use. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): WorkerConfig {
  const logLevel = env.LOG_LEVEL ?? 'info';
  if (!LOG_LEVELS.includes(logLevel)) {
    throw new Error(`LOG_LEVEL must be one of ${LOG_LEVELS.join(', ')}, got "${logLevel}"`);
  }
  return {
    mqttUrl: env.MQTT_URL ?? 'mqtt://localhost:1883',
    intervalMs: parseInteger('PUBLISH_INTERVAL_MS', env.PUBLISH_INTERVAL_MS ?? '2000', 100),
    seed: env.SIM_SEED === undefined ? undefined : parseInteger('SIM_SEED', env.SIM_SEED, 0),
    logLevel,
  };
}
