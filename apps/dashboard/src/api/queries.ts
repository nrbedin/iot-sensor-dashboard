import type { SensorKind, ThresholdDto } from '@iot/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { seriesWindow, type TimeRange } from '../lib/ranges';
import { api } from './client';

export const queryKeys = {
  devices: ['devices'] as const,
  activeAlerts: ['alerts', 'active'] as const,
  recentAlerts: ['alerts', 'recent'] as const,
  thresholds: ['thresholds'] as const,
  series: (deviceId: string, kind: SensorKind, range: TimeRange['id']) =>
    ['series', deviceId, kind, range] as const,
};

export const useDevices = () => useQuery({ queryKey: queryKeys.devices, queryFn: api.devices });

export const useActiveAlerts = () =>
  useQuery({ queryKey: queryKeys.activeAlerts, queryFn: () => api.alerts({ active: true }) });

export const useRecentAlerts = () =>
  useQuery({
    queryKey: queryKeys.recentAlerts,
    queryFn: () => api.alerts({ active: false, limit: 6 }),
  });

export const useThresholds = () =>
  useQuery({ queryKey: queryKeys.thresholds, queryFn: api.thresholds });

/** Aggregated series, refreshed every 15 s (the live values come from the stream). */
export const useSeries = (deviceId: string, kind: SensorKind, range: TimeRange) =>
  useQuery({
    queryKey: queryKeys.series(deviceId, kind, range.id),
    queryFn: () => api.series({ deviceId, kind, ...seriesWindow(range) }),
    refetchInterval: 15_000,
    placeholderData: (previous) => previous,
  });

export const useSaveThreshold = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (threshold: ThresholdDto) => api.saveThreshold(threshold),
    onSuccess: (saved) => {
      client.setQueryData<ThresholdDto[]>(queryKeys.thresholds, (list) =>
        list?.map((t) => (t.kind === saved.kind ? saved : t)),
      );
    },
  });
};
