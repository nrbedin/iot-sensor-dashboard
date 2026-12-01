#!/usr/bin/env node
// Smoke test against a running system (docker compose in CI, or anything else):
// the dashboard is served, the API is ready, readings arrive and the stream works.
//
//   node scripts/smoke.mjs [baseUrl]     default http://localhost:8080

const base = process.argv[2] ?? 'http://localhost:8080';
const deadline = Date.now() + 90_000;

async function eventually(name, check) {
  let lastError;
  while (Date.now() < deadline) {
    try {
      const detail = await check();
      console.log(`ok   ${name}${detail ? `: ${detail}` : ''}`);
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
  console.error(`FAIL ${name}: ${lastError?.message ?? lastError}`);
  process.exit(1);
}

async function json(path) {
  const response = await fetch(base + path);
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response.json();
}

await eventually('dashboard is served', async () => {
  const html = await (await fetch(base + '/')).text();
  if (!html.includes('<div id="root">')) throw new Error('no app shell');
});

await eventually('API is ready', async () => {
  const health = await json('/health/ready');
  if (health.status !== 'ok') throw new Error(JSON.stringify(health));
  return Object.keys(health.checks).join(', ');
});

await eventually('readings from both devices are stored', async () => {
  const devices = await json('/v1/devices');
  const ids = devices.filter((d) => d.latest.temperature).map((d) => d.id);
  if (!ids.includes('greenhouse-01') || !ids.includes('server-room-01')) {
    throw new Error(`devices so far: ${ids.join(', ') || 'none'}`);
  }
  return ids.join(', ');
});

await eventually('OpenAPI document is published', async () => {
  const spec = await json('/docs/json');
  return `${Object.keys(spec.paths).length} paths`;
});

await eventually('WebSocket stream delivers readings', () => {
  const url = base.replace(/^http/, 'ws') + '/v1/stream';
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error('no message within 10 s'));
    }, 10_000);
    ws.onmessage = (message) => {
      clearTimeout(timer);
      ws.close();
      resolve(`first event: ${JSON.parse(message.data).type}`);
    };
    ws.onerror = () => {
      clearTimeout(timer);
      reject(new Error('could not connect'));
    };
  });
});

console.log('\nAll smoke checks passed.');
