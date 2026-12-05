import type { Reading } from '@iot/shared';
import type { DoorState } from './commands.js';
import type { AnalogProfile, DeviceProfile, DoorProfile } from './devices.js';
import type { Random } from './random.js';

const round = (value: number, decimals: number) => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Next value of an analog sensor: mean reversion plus noise, with rare spikes. */
export function nextAnalogValue(current: number, profile: AnalogProfile, random: Random): number {
  let next = current + profile.reversion * (profile.base - current);
  next += profile.noise * (random() * 2 - 1);
  if (random() < profile.spikeChance) {
    next += random() < 0.5 ? -profile.spike : profile.spike;
  }
  return round(clamp(next, profile.min, profile.max), 1);
}

/** Next state of a door sensor: 1 means open, 0 means closed. */
export function nextDoorValue(current: 0 | 1, profile: DoorProfile, random: Random): 0 | 1 {
  if (current === 0) return random() < profile.openChance ? 1 : 0;
  return random() < profile.closeChance ? 0 : 1;
}

interface DeviceState {
  temperature: number;
  humidity: number;
  door: 0 | 1;
}

/** Keeps the state of every simulated device and produces one reading per sensor per tick. */
export class Simulation {
  private readonly states = new Map<string, DeviceState>();
  /** Doors held open or closed by a command, instead of moving at random. */
  private readonly heldDoors = new Map<string, 0 | 1>();

  constructor(
    private readonly devices: readonly DeviceProfile[],
    private readonly random: Random,
  ) {
    for (const device of devices) {
      this.states.set(device.deviceId, {
        temperature: device.sensors.temperature.base,
        humidity: device.sensors.humidity.base,
        door: 0,
      });
    }
  }

  /** Holds a device's door open or closed, or lets it move at random again ("auto"). */
  setDoor(deviceId: string, state: DoorState): void {
    if (!this.states.has(deviceId)) throw new Error(`Unknown device: ${deviceId}`);
    if (state === 'auto') this.heldDoors.delete(deviceId);
    else this.heldDoors.set(deviceId, state === 'open' ? 1 : 0);
  }

  tick(now: Date): Reading[] {
    const measuredAt = now.toISOString();
    return this.devices.flatMap((device) => {
      const state = this.states.get(device.deviceId);
      if (!state) throw new Error(`Unknown device: ${device.deviceId}`);

      state.temperature = nextAnalogValue(
        state.temperature,
        device.sensors.temperature,
        this.random,
      );
      state.humidity = nextAnalogValue(state.humidity, device.sensors.humidity, this.random);
      // Draw the random value even when held, so a held door does not shift the other sensors.
      const randomDoor = nextDoorValue(state.door, device.sensors.door, this.random);
      state.door = this.heldDoors.get(device.deviceId) ?? randomDoor;

      const { deviceId } = device;
      return [
        { deviceId, kind: 'temperature', value: state.temperature, measuredAt },
        { deviceId, kind: 'humidity', value: state.humidity, measuredAt },
        { deviceId, kind: 'door', value: state.door, measuredAt },
      ] satisfies Reading[];
    });
  }
}
