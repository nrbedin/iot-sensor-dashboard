import { isSensorKind, parseReading } from '@iot/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_DEVICES, type AnalogProfile } from './devices.js';
import { seededRandom } from './random.js';
import { nextAnalogValue, nextDoorValue, Simulation } from './simulation.js';

const profile: AnalogProfile = {
  base: 20,
  noise: 1,
  reversion: 0.1,
  spikeChance: 0,
  spike: 10,
  min: 0,
  max: 40,
};

/** A fake random source that returns the given values in order. */
const sequence = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length] ?? 0;
};

describe('nextAnalogValue', () => {
  it('drifts back towards the base when there is no noise', () => {
    // random() = 0.5 gives zero noise; the second value skips the spike.
    expect(nextAnalogValue(30, profile, sequence(0.5, 0.99))).toBe(29);
  });

  it('adds noise of at most the configured size', () => {
    expect(nextAnalogValue(20, profile, sequence(0.999999, 0.99))).toBe(21);
    expect(nextAnalogValue(20, profile, sequence(0, 0.99))).toBe(19);
  });

  it('applies a spike up or down', () => {
    const spiky = { ...profile, spikeChance: 1 };
    expect(nextAnalogValue(20, spiky, sequence(0.5, 0, 0.9))).toBe(30);
    expect(nextAnalogValue(20, spiky, sequence(0.5, 0, 0.1))).toBe(10);
  });

  it('clamps to the physical range', () => {
    const spiky = { ...profile, spikeChance: 1, spike: 100 };
    expect(nextAnalogValue(20, spiky, sequence(0.5, 0, 0.9))).toBe(40);
    expect(nextAnalogValue(20, spiky, sequence(0.5, 0, 0.1))).toBe(0);
  });

  it('rounds to one decimal place', () => {
    expect(nextAnalogValue(20, profile, sequence(0.6234, 0.99))).toBe(20.2);
  });
});

describe('nextDoorValue', () => {
  const door = { openChance: 0.1, closeChance: 0.5 };

  it('opens a closed door with openChance', () => {
    expect(nextDoorValue(0, door, () => 0.05)).toBe(1);
    expect(nextDoorValue(0, door, () => 0.1)).toBe(0);
  });

  it('closes an open door with closeChance', () => {
    expect(nextDoorValue(1, door, () => 0.4)).toBe(0);
    expect(nextDoorValue(1, door, () => 0.5)).toBe(1);
  });
});

describe('Simulation', () => {
  const now = new Date('2026-01-01T12:00:00.000Z');

  it('produces one valid reading per sensor per device', () => {
    const readings = new Simulation(DEFAULT_DEVICES, seededRandom(1)).tick(now);

    expect(readings).toHaveLength(DEFAULT_DEVICES.length * 3);
    for (const reading of readings) {
      expect(parseReading(reading)).toEqual({ ok: true, value: reading });
      expect(isSensorKind(reading.kind)).toBe(true);
      expect(reading.measuredAt).toBe(now.toISOString());
    }
  });

  it('is reproducible with the same seed', () => {
    const run = () => {
      const simulation = new Simulation(DEFAULT_DEVICES, seededRandom(99));
      return Array.from({ length: 20 }, () => simulation.tick(now));
    };
    expect(run()).toEqual(run());
  });

  it('keeps every value inside its physical range over a long run', () => {
    const simulation = new Simulation(DEFAULT_DEVICES, seededRandom(123));
    for (let i = 0; i < 5_000; i++) {
      for (const reading of simulation.tick(now)) {
        const device = DEFAULT_DEVICES.find((d) => d.deviceId === reading.deviceId);
        if (!device) throw new Error('unknown device');
        if (reading.kind === 'door') {
          expect([0, 1]).toContain(reading.value);
        } else {
          const { min, max } = device.sensors[reading.kind];
          expect(reading.value).toBeGreaterThanOrEqual(min);
          expect(reading.value).toBeLessThanOrEqual(max);
        }
      }
    }
  });
});

describe('Simulation.setDoor', () => {
  const now = new Date('2026-01-01T12:00:00.000Z');
  const doors = (readings: { deviceId: string; kind: string; value: number }[]) =>
    readings.filter((r) => r.kind === 'door').map((r) => [r.deviceId, r.value]);

  it('holds a door open or closed until set back to auto', () => {
    const simulation = new Simulation(DEFAULT_DEVICES, seededRandom(1));
    simulation.setDoor('greenhouse-01', 'open');
    for (let i = 0; i < 50; i++) {
      expect(doors(simulation.tick(now))).toContainEqual(['greenhouse-01', 1]);
    }
    simulation.setDoor('greenhouse-01', 'closed');
    for (let i = 0; i < 50; i++) {
      expect(doors(simulation.tick(now))).toContainEqual(['greenhouse-01', 0]);
    }
  });

  it('goes back to random doors on auto', () => {
    const simulation = new Simulation(DEFAULT_DEVICES, seededRandom(1));
    simulation.setDoor('server-room-01', 'open');
    simulation.setDoor('server-room-01', 'auto');
    const values = new Set<number>();
    for (let i = 0; i < 500; i++) {
      for (const [, value] of doors(simulation.tick(now))) values.add(value as number);
    }
    expect(values).toEqual(new Set([0, 1]));
  });

  it('does not change the other sensors of the run', () => {
    const plain = new Simulation(DEFAULT_DEVICES, seededRandom(5));
    const held = new Simulation(DEFAULT_DEVICES, seededRandom(5));
    held.setDoor('greenhouse-01', 'open');
    const analog = (s: Simulation) => s.tick(now).filter((r) => r.kind !== 'door');
    for (let i = 0; i < 20; i++) expect(analog(held)).toEqual(analog(plain));
  });

  it('rejects unknown devices', () => {
    const simulation = new Simulation(DEFAULT_DEVICES, seededRandom(1));
    expect(() => simulation.setDoor('attic-01', 'open')).toThrow('Unknown device');
  });
});
