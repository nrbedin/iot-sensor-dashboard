import { describe, expect, it, vi } from 'vitest';
import { HealthService, type HealthCheck } from './health.service.js';

const passing = (name: string): HealthCheck => ({ name, check: async () => undefined });
const failing = (name: string, message: string): HealthCheck => ({
  name,
  check: async () => {
    throw new Error(message);
  },
});

describe('HealthService.live', () => {
  it('reports uptime in whole seconds', () => {
    let now = 1_000;
    const service = new HealthService([], { now: () => now });
    now += 65_900;
    expect(service.live()).toEqual({ status: 'ok', uptimeSeconds: 65 });
  });
});

describe('HealthService.ready', () => {
  it('is ok with no checks', async () => {
    expect(await new HealthService([]).ready()).toEqual({ status: 'ok', checks: {} });
  });

  it('is ok when every check passes', async () => {
    const report = await new HealthService([passing('database'), passing('mqtt')]).ready();
    expect(report.status).toBe('ok');
    expect(report.checks.database?.status).toBe('ok');
    expect(report.checks.mqtt?.status).toBe('ok');
  });

  it('fails when any check fails, keeping the reason', async () => {
    const report = await new HealthService([
      passing('database'),
      failing('mqtt', 'connection refused'),
    ]).ready();
    expect(report.status).toBe('error');
    expect(report.checks.database?.status).toBe('ok');
    expect(report.checks.mqtt).toMatchObject({ status: 'error', error: 'connection refused' });
  });

  it('reports non-Error rejections as text', async () => {
    const check: HealthCheck = { name: 'odd', check: () => Promise.reject('nope') };
    const report = await new HealthService([check]).ready();
    expect(report.checks.odd).toMatchObject({ status: 'error', error: 'nope' });
  });

  it('fails a check that takes longer than the timeout', async () => {
    vi.useFakeTimers();
    try {
      const hanging: HealthCheck = { name: 'slow', check: () => new Promise(() => undefined) };
      const pending = new HealthService([hanging], { timeoutMs: 50 }).ready();
      await vi.advanceTimersByTimeAsync(50);
      expect((await pending).checks.slow).toMatchObject({
        status: 'error',
        error: 'timed out after 50 ms',
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
