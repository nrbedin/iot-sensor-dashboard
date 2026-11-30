import { describe, expect, it } from 'vitest';
import { loadConfig, LOCAL_DATABASE_URL } from './config.js';

describe('loadConfig', () => {
  it('uses local defaults', () => {
    expect(loadConfig({})).toEqual({
      host: '0.0.0.0',
      port: 3000,
      logLevel: 'info',
      databaseUrl: LOCAL_DATABASE_URL,
      mqttUrl: 'mqtt://localhost:1883',
    });
  });

  it('reads every variable', () => {
    expect(
      loadConfig({
        HOST: '127.0.0.1',
        PORT: '8080',
        LOG_LEVEL: 'debug',
        DATABASE_URL: 'postgresql://u:p@db:5432/iot',
        MQTT_URL: 'mqtt://broker:1883',
      }),
    ).toEqual({
      host: '127.0.0.1',
      port: 8080,
      logLevel: 'debug',
      databaseUrl: 'postgresql://u:p@db:5432/iot',
      mqttUrl: 'mqtt://broker:1883',
    });
  });

  it.each(['abc', '-1', '70000', '1.5'])('rejects PORT=%s', (value) => {
    expect(() => loadConfig({ PORT: value })).toThrow('PORT');
  });

  it('rejects an unknown log level', () => {
    expect(() => loadConfig({ LOG_LEVEL: 'loud' })).toThrow('LOG_LEVEL');
  });
});
