import type { SensorKind } from '@iot/shared';

/** How an analog sensor drifts around its normal value. */
export interface AnalogProfile {
  /** Value the sensor drifts back to. */
  base: number;
  /** Largest random step per tick, in the sensor unit. */
  noise: number;
  /** Fraction of the distance to `base` recovered per tick (0..1). */
  reversion: number;
  /** Chance per tick of a sudden spike, used to trigger alerts. */
  spikeChance: number;
  /** Size of a spike, in the sensor unit (applied up or down). */
  spike: number;
  /** Physical limits; values are clamped to this range. */
  min: number;
  max: number;
}

/** How a door sensor opens and closes. */
export interface DoorProfile {
  /** Chance per tick that a closed door opens. */
  openChance: number;
  /** Chance per tick that an open door closes. */
  closeChance: number;
}

export interface DeviceProfile {
  deviceId: string;
  label: string;
  sensors: {
    temperature: AnalogProfile;
    humidity: AnalogProfile;
    door: DoorProfile;
  };
}

export type AnalogKind = Exclude<SensorKind, 'door'>;

/** The fictional site: a greenhouse and a small server room. */
export const DEFAULT_DEVICES: readonly DeviceProfile[] = [
  {
    deviceId: 'greenhouse-01',
    label: 'Greenhouse',
    sensors: {
      temperature: {
        base: 24,
        noise: 0.4,
        reversion: 0.05,
        spikeChance: 0.01,
        spike: 8,
        min: 0,
        max: 50,
      },
      humidity: {
        base: 70,
        noise: 1.5,
        reversion: 0.05,
        spikeChance: 0.01,
        spike: 15,
        min: 0,
        max: 100,
      },
      door: { openChance: 0.03, closeChance: 0.3 },
    },
  },
  {
    deviceId: 'server-room-01',
    label: 'Server room',
    sensors: {
      temperature: {
        base: 21,
        noise: 0.2,
        reversion: 0.08,
        spikeChance: 0.01,
        spike: 6,
        min: 10,
        max: 45,
      },
      humidity: {
        base: 45,
        noise: 0.8,
        reversion: 0.08,
        spikeChance: 0.005,
        spike: 12,
        min: 0,
        max: 100,
      },
      door: { openChance: 0.01, closeChance: 0.5 },
    },
  },
];
