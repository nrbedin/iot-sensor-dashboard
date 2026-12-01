import type { AlertDto, DeviceSummary, Reading, StreamEvent } from '@iot/shared';

/** Updates the device list with a new reading (latest value and last seen). */
export function applyReading(
  devices: DeviceSummary[] | undefined,
  reading: Reading,
): DeviceSummary[] | undefined {
  if (!devices) return devices;
  const latest = { value: reading.value, measuredAt: reading.measuredAt };
  const index = devices.findIndex((d) => d.id === reading.deviceId);
  if (index === -1) {
    const device: DeviceSummary = {
      id: reading.deviceId,
      firstSeenAt: reading.measuredAt,
      lastSeenAt: reading.measuredAt,
      latest: { [reading.kind]: latest },
    };
    return [...devices, device].sort((a, b) => a.id.localeCompare(b.id));
  }
  const current = devices[index] as DeviceSummary;
  const previous = current.latest[reading.kind];
  if (previous && previous.measuredAt > reading.measuredAt) return devices;
  const updated: DeviceSummary = {
    ...current,
    lastSeenAt: current.lastSeenAt > reading.measuredAt ? current.lastSeenAt : reading.measuredAt,
    latest: { ...current.latest, [reading.kind]: latest },
  };
  return devices.map((d, i) => (i === index ? updated : d));
}

/** Keeps the list of open alerts in sync: opened ones go first, closed ones leave. */
export function applyAlert(
  active: AlertDto[] | undefined,
  event: Extract<StreamEvent, { type: 'alert.opened' | 'alert.closed' }>,
): AlertDto[] | undefined {
  if (!active) return active;
  const others = active.filter((a) => a.id !== event.data.id);
  return event.type === 'alert.opened' ? [event.data, ...others] : others;
}
