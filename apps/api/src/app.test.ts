import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from './app.js';

let app: FastifyInstance;

afterEach(async () => {
  await app.close();
});

describe('health routes', () => {
  it('GET /health/live is always ok', async () => {
    app = await buildApp({ logLevel: 'silent' });
    const response = await app.inject({ method: 'GET', url: '/health/live' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: 'ok' });
  });

  it('GET /health/ready is 200 when dependencies are healthy', async () => {
    app = await buildApp({
      logLevel: 'silent',
      healthChecks: [{ name: 'database', check: async () => undefined }],
    });
    const response = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: 'ok', checks: { database: { status: 'ok' } } });
  });

  it('GET /health/ready is 503 when a dependency fails', async () => {
    app = await buildApp({
      logLevel: 'silent',
      healthChecks: [
        {
          name: 'mqtt',
          check: async () => {
            throw new Error('broker unreachable');
          },
        },
      ],
    });
    const response = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      status: 'error',
      checks: { mqtt: { status: 'error', error: 'broker unreachable' } },
    });
  });
});

describe('sensor routes', () => {
  it('GET /v1/sensor-kinds lists every kind with its unit', async () => {
    app = await buildApp({ logLevel: 'silent' });
    const response = await app.inject({ method: 'GET', url: '/v1/sensor-kinds' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      { kind: 'temperature', unit: '°C' },
      { kind: 'humidity', unit: '%' },
      { kind: 'door', unit: 'open' },
    ]);
  });
});

describe('errors', () => {
  it('returns a JSON 404 for unknown routes', async () => {
    app = await buildApp({ logLevel: 'silent' });
    const response = await app.inject({ method: 'GET', url: '/nope' });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      statusCode: 404,
      error: 'Not Found',
      message: 'Route GET /nope not found',
    });
  });

  it('keeps the message of client errors', async () => {
    app = await buildApp({ logLevel: 'silent' });
    app.get('/teapot', async () => {
      throw Object.assign(new Error('short and stout'), { statusCode: 418 });
    });
    const response = await app.inject({ method: 'GET', url: '/teapot' });
    expect(response.statusCode).toBe(418);
    expect(response.json()).toEqual({
      statusCode: 418,
      error: "I'm a Teapot",
      message: 'short and stout',
    });
  });

  it('hides the details of server errors', async () => {
    app = await buildApp({ logLevel: 'silent' });
    app.get('/boom', async () => {
      throw new Error('database password is hunter2');
    });
    const response = await app.inject({ method: 'GET', url: '/boom' });
    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Something went wrong',
    });
  });

  it('returns 400 with the validation message for invalid input', async () => {
    app = await buildApp({ logLevel: 'silent' });
    app.get(
      '/validated',
      {
        schema: {
          querystring: {
            type: 'object',
            properties: { limit: { type: 'integer', maximum: 10 } },
          },
        },
      },
      async () => ({}),
    );
    const response = await app.inject({ method: 'GET', url: '/validated?limit=50' });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ statusCode: 400, error: 'Bad Request' });
    expect(response.json().message).toContain('limit');
  });
});

describe('request id', () => {
  it('generates one and returns it in x-request-id', async () => {
    app = await buildApp({ logLevel: 'silent' });
    const response = await app.inject({ method: 'GET', url: '/health/live' });
    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('reuses the one sent by the client', async () => {
    app = await buildApp({ logLevel: 'silent' });
    const response = await app.inject({
      method: 'GET',
      url: '/health/live',
      headers: { 'x-request-id': 'abc-123' },
    });
    expect(response.headers['x-request-id']).toBe('abc-123');
  });
});

describe('OpenAPI', () => {
  it('serves the document with every route', async () => {
    app = await buildApp({ logLevel: 'silent', version: '1.2.3' });
    const response = await app.inject({ method: 'GET', url: '/docs/json' });
    expect(response.statusCode).toBe(200);
    const spec = response.json();
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.info.version).toBe('1.2.3');
    expect(spec.info.contact).toEqual({ name: 'Naiara Bedin', url: 'https://nrbedin.github.io' });
    expect(spec.externalDocs.url).toBe('https://github.com/nrbedin/iot-sensor-dashboard');
    expect(spec.components.schemas.ErrorResponse).toBeDefined();
    expect(
      spec.paths['/v1/sensor-kinds'].get.responses['500'].content['application/json'].schema,
    ).toEqual({ $ref: '#/components/schemas/ErrorResponse' });
    expect(Object.keys(spec.paths)).toEqual(
      expect.arrayContaining(['/health/live', '/health/ready', '/v1/sensor-kinds']),
    );
  });

  it('serves the Swagger UI', async () => {
    app = await buildApp({ logLevel: 'silent' });
    const response = await app.inject({ method: 'GET', url: '/docs/' });
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('text/html');
  });

  it('keeps the Swagger UI branding and names the page', async () => {
    app = await buildApp({ logLevel: 'silent' });
    const html = (await app.inject({ method: 'GET', url: '/docs/' })).body;
    const initializer = (
      await app.inject({ method: 'GET', url: '/docs/static/swagger-initializer.js' })
    ).body;
    expect(html).toContain('<title>IoT Sensor Dashboard API · Swagger</title>');
    expect(initializer).not.toContain('Replace the logo');
  });
});
