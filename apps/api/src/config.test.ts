import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

describe('loadConfig', () => {
  it('uses local defaults', () => {
    expect(loadConfig({})).toEqual({ host: '0.0.0.0', port: 3000, logLevel: 'info' });
  });

  it('reads every variable', () => {
    expect(loadConfig({ HOST: '127.0.0.1', PORT: '8080', LOG_LEVEL: 'debug' })).toEqual({
      host: '127.0.0.1',
      port: 8080,
      logLevel: 'debug',
    });
  });

  it.each(['abc', '-1', '70000', '1.5'])('rejects PORT=%s', (value) => {
    expect(() => loadConfig({ PORT: value })).toThrow('PORT');
  });

  it('rejects an unknown log level', () => {
    expect(() => loadConfig({ LOG_LEVEL: 'loud' })).toThrow('LOG_LEVEL');
  });
});
