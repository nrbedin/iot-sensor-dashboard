import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

describe('loadConfig', () => {
  it('uses local defaults', () => {
    expect(loadConfig({})).toEqual({
      mqttUrl: 'mqtt://localhost:1883',
      intervalMs: 2000,
      seed: undefined,
      logLevel: 'info',
    });
  });

  it('reads every variable', () => {
    expect(
      loadConfig({
        MQTT_URL: 'mqtt://broker:1883',
        PUBLISH_INTERVAL_MS: '500',
        SIM_SEED: '7',
        LOG_LEVEL: 'debug',
      }),
    ).toEqual({ mqttUrl: 'mqtt://broker:1883', intervalMs: 500, seed: 7, logLevel: 'debug' });
  });

  it.each(['abc', '1.5', '50'])('rejects PUBLISH_INTERVAL_MS=%s', (value) => {
    expect(() => loadConfig({ PUBLISH_INTERVAL_MS: value })).toThrow('PUBLISH_INTERVAL_MS');
  });

  it('rejects a negative seed', () => {
    expect(() => loadConfig({ SIM_SEED: '-1' })).toThrow('SIM_SEED');
  });

  it('rejects an unknown log level', () => {
    expect(() => loadConfig({ LOG_LEVEL: 'loud' })).toThrow('LOG_LEVEL');
  });
});
