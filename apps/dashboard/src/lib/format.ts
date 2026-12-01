import type { SensorKind } from '@iot/shared';

const LOCALE = 'pt-BR';

export const SENSOR_LABELS: Record<SensorKind, string> = {
  temperature: 'Temperatura',
  humidity: 'Umidade',
  door: 'Porta',
};

export const DEVICE_LABELS: Record<string, string> = {
  'greenhouse-01': 'Estufa',
  'server-room-01': 'Sala de servidores',
};

export const deviceLabel = (id: string) => DEVICE_LABELS[id] ?? id;

const number = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });

/** A value with its unit, as people read it: "24,3 °C", "70 %", "Aberta". */
export function formatValue(kind: SensorKind, value: number): string {
  if (kind === 'door') return value === 1 ? 'Aberta' : 'Fechada';
  return `${number.format(value)} ${kind === 'temperature' ? '°C' : '%'}`;
}

export function formatTime(iso: string | number): string {
  return new Date(iso).toLocaleTimeString(LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/** "agora", "há 12 s", "há 3 min", "há 2 h". */
export function formatAgo(iso: string, now: number = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (seconds < 5) return 'agora';
  if (seconds < 60) return `há ${seconds} s`;
  if (seconds < 3600) return `há ${Math.floor(seconds / 60)} min`;
  return `há ${Math.floor(seconds / 3600)} h`;
}

/** "45 s", "3 min", "1 h 05 min". */
export function formatDuration(fromIso: string, toIso: string): string {
  const seconds = Math.max(0, Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 1000));
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}
