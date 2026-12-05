#!/usr/bin/env node
// Opens or closes a simulated door on demand, to see alerts open and close.
//
//   npm run door -- greenhouse-01 open
//   npm run door -- greenhouse-01 closed
//   npm run door -- greenhouse-01 auto      back to random
//
// Devices: greenhouse-01, server-room-01. Broker: MQTT_URL (default mqtt://localhost:1883).

import { connectAsync } from 'mqtt';

const [deviceId, state] = process.argv.slice(2);
const states = ['open', 'closed', 'auto'];
// The simulator's devices (apps/worker/src/devices.ts).
const devices = ['greenhouse-01', 'server-room-01'];

if (!devices.includes(deviceId) || !states.includes(state)) {
  console.error('Usage: npm run door -- <deviceId> <open|closed|auto>');
  console.error(`Devices: ${devices.join(', ')}`);
  console.error('Example: npm run door -- greenhouse-01 open');
  process.exit(1);
}

const url = process.env.MQTT_URL ?? 'mqtt://localhost:1883';
const client = await connectAsync(url, { connectTimeout: 3000, reconnectPeriod: 0 }).catch(() => {
  console.error(`Could not reach the broker at ${url}. Is \`npm run dev:all\` running?`);
  process.exit(1);
});
await client.publishAsync(`simulator/${deviceId}/door`, state, { qos: 1 });
await client.endAsync();

const meaning = {
  open: 'held open (alerts while open)',
  closed: 'held closed',
  auto: 'back to opening and closing at random',
};
console.log(`${deviceId}: door ${meaning[state]}.`);
