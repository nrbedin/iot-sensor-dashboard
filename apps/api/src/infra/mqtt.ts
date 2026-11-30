import type { HealthCheck } from '../modules/health/health.service.js';

export function mqttHealthCheck(client: { connected: boolean }): HealthCheck {
  return {
    name: 'mqtt',
    check: async () => {
      if (!client.connected) throw new Error('not connected to the broker');
    },
  };
}
