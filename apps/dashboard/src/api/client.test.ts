import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubFetch } from '../test/utils';
import { api, ApiError } from './client';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api', () => {
  it('builds the series query string', async () => {
    const fetch = vi.fn(stubFetch({ '/v1/readings/series': [] }));
    vi.stubGlobal('fetch', fetch);

    await api.series({
      deviceId: 'greenhouse-01',
      kind: 'humidity',
      from: '2026-01-01T11:00:00.000Z',
      to: '2026-01-01T12:00:00.000Z',
      bucketSeconds: 60,
    });

    const url = new URL(String(fetch.mock.calls[0]?.[0]), 'http://x');
    expect(url.pathname).toBe('/v1/readings/series');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      deviceId: 'greenhouse-01',
      kind: 'humidity',
      from: '2026-01-01T11:00:00.000Z',
      to: '2026-01-01T12:00:00.000Z',
      bucketSeconds: '60',
    });
  });

  it('skips undefined parameters', async () => {
    const fetch = vi.fn(stubFetch({ '/v1/alerts': [] }));
    vi.stubGlobal('fetch', fetch);
    await api.alerts({ active: true });
    expect(String(fetch.mock.calls[0]?.[0])).toBe('/v1/alerts?active=true');
  });

  it('sends thresholds as JSON with PUT', async () => {
    const fetch = vi.fn(
      stubFetch({ '/v1/thresholds/temperature': { kind: 'temperature', min: null, max: 28 } }),
    );
    vi.stubGlobal('fetch', fetch);

    await api.saveThreshold({ kind: 'temperature', min: null, max: 28 });

    const init = fetch.mock.calls[0]?.[1];
    expect(init?.method).toBe('PUT');
    expect(JSON.parse(String(init?.body))).toEqual({ min: null, max: 28 });
  });

  it('turns an error response into an ApiError with the API message', async () => {
    vi.stubGlobal(
      'fetch',
      stubFetch({
        '/v1/thresholds': new Response(
          JSON.stringify({
            statusCode: 400,
            error: 'Bad Request',
            message: 'min must be less than or equal to max',
          }),
          { status: 400 },
        ),
      }),
    );
    const error = await api.thresholds().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, message: 'min must be less than or equal to max' });
  });

  it('falls back to the status when the body is not JSON', async () => {
    vi.stubGlobal('fetch', stubFetch({ '/v1/devices': new Response('oops', { status: 502 }) }));
    await expect(api.devices()).rejects.toThrow('HTTP 502');
  });
});
