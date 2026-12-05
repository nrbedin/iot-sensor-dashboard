import { isDeviceId } from '@iot/shared';

/**
 * Demo controls for the simulator, sent over MQTT:
 *   simulator/{deviceId}/door   payload "open" | "closed" | "auto"
 * "open" and "closed" hold the door in that state; "auto" goes back to random.
 */
export const COMMAND_TOPIC_FILTER = 'simulator/+/door';

export const DOOR_STATES = ['open', 'closed', 'auto'] as const;
export type DoorState = (typeof DOOR_STATES)[number];

export interface DoorCommand {
  deviceId: string;
  state: DoorState;
}

export function parseDoorCommand(topic: string, payload: Buffer | string): DoorCommand | null {
  const [root, deviceId, target, ...rest] = topic.split('/');
  if (root !== 'simulator' || target !== 'door' || rest.length > 0 || !isDeviceId(deviceId)) {
    return null;
  }
  const state = payload.toString().trim().toLowerCase();
  return (DOOR_STATES as readonly string[]).includes(state)
    ? { deviceId, state: state as DoorState }
    : null;
}
