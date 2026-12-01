import type { AlertDto, DeviceSummary, SensorKind, SeriesPoint, ThresholdDto } from '@iot/shared';

/** An error answered by the API, with its `{ statusCode, error, message }` body. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { accept: 'application/json', ...init?.headers },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new ApiError(response.status, body?.message ?? `HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

const query = (params: Record<string, string | number | boolean | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, String(value));
  }
  return search.toString();
};

export const api = {
  devices: () => request<DeviceSummary[]>('/v1/devices'),

  series: (params: {
    deviceId: string;
    kind: SensorKind;
    from: string;
    to: string;
    bucketSeconds: number;
  }) => request<SeriesPoint[]>(`/v1/readings/series?${query(params)}`),

  alerts: (params: { active?: boolean; limit?: number }) =>
    request<AlertDto[]>(`/v1/alerts?${query(params)}`),

  thresholds: () => request<ThresholdDto[]>('/v1/thresholds'),

  saveThreshold: ({ kind, min, max }: ThresholdDto) =>
    request<ThresholdDto>(`/v1/thresholds/${kind}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ min, max }),
    }),
};
