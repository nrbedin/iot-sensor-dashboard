import type { SensorKind } from '@iot/shared';
import { useEffect, useState } from 'react';
import {
  useActiveAlerts,
  useDevices,
  useRecentAlerts,
  useSeries,
  useThresholds,
} from './api/queries';
import { AlertsPanel } from './components/AlertsPanel';
import { DeviceCards } from './components/DeviceCards';
import { SensorChart } from './components/SensorChart';
import { StreamBadge } from './components/StreamBadge';
import { ThemeToggle } from './components/ThemeToggle';
import { ThresholdsForm } from './components/ThresholdsForm';
import { describeError } from './lib/errors';
import { deviceLabel, SENSOR_LABELS } from './lib/format';
import { TIME_RANGES, type TimeRange } from './lib/ranges';
import { useStream } from './stream/useStream';

type ChartKind = Exclude<SensorKind, 'door'>;

const AUTHOR_LINKS = [
  { label: 'Portfólio', href: 'https://nrbedin.github.io' },
  { label: 'GitHub', href: 'https://github.com/nrbedin' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/naiara-bedin' },
  { label: 'Código-fonte', href: 'https://github.com/nrbedin/iot-sensor-dashboard' },
];
const CHART_KINDS: ChartKind[] = ['temperature', 'humidity'];

/** Re-renders every few seconds so "há 12 s" stays true. */
function useNow(intervalMs = 5000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export function App() {
  const status = useStream();
  const now = useNow();

  const devices = useDevices();
  const activeAlerts = useActiveAlerts();
  const recentAlerts = useRecentAlerts();
  const thresholds = useThresholds();

  const [deviceId, setDeviceId] = useState('greenhouse-01');
  const [kind, setKind] = useState<ChartKind>('temperature');
  const [range, setRange] = useState<TimeRange>(TIME_RANGES[0] as TimeRange);
  const series = useSeries(deviceId, kind, range);

  const deviceIds = devices.data?.map((d) => d.id) ?? [];

  return (
    <div className="page">
      <header className="topbar">
        <div>
          <h1>IoT Sensor Dashboard</h1>
          <p className="muted">Estufa e sala de servidores simuladas · dados fictícios</p>
        </div>
        <div className="topbar__actions">
          <ThemeToggle />
          <StreamBadge status={status} />
        </div>
      </header>

      {devices.isError && (
        <p className="form-error" role="alert">
          Não foi possível carregar os dispositivos. {describeError(devices.error)}
        </p>
      )}

      <section aria-label="Dispositivos">
        {devices.data && (
          <DeviceCards devices={devices.data} activeAlerts={activeAlerts.data ?? []} now={now} />
        )}
      </section>

      <div className="grid">
        <section className="panel" aria-labelledby="chart-title">
          <div className="panel__header">
            <h2 id="chart-title">
              {SENSOR_LABELS[kind]} · {deviceLabel(deviceId)}
            </h2>
          </div>
          <div className="filters" role="group" aria-label="Filtros do gráfico">
            <select
              aria-label="Dispositivo"
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
            >
              {(deviceIds.length ? deviceIds : [deviceId]).map((id) => (
                <option key={id} value={id}>
                  {deviceLabel(id)}
                </option>
              ))}
            </select>
            <div className="segmented" role="radiogroup" aria-label="Sensor">
              {CHART_KINDS.map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={k === kind}
                  onClick={() => setKind(k)}
                >
                  {SENSOR_LABELS[k]}
                </button>
              ))}
            </div>
            <div className="segmented" role="radiogroup" aria-label="Período">
              {TIME_RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={r.id === range.id}
                  onClick={() => setRange(r)}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          {series.data && (
            <SensorChart
              kind={kind}
              series={series.data}
              threshold={thresholds.data?.find((t) => t.kind === kind)}
              from={now - range.ms}
              to={now}
            />
          )}
        </section>

        <section className="panel" aria-labelledby="alerts-title">
          <div className="panel__header">
            <h2 id="alerts-title">Alertas</h2>
          </div>
          <AlertsPanel
            active={activeAlerts.data ?? []}
            recent={recentAlerts.data ?? []}
            now={now}
          />
        </section>
      </div>

      <section className="panel" aria-labelledby="thresholds-title">
        <div className="panel__header">
          <h2 id="thresholds-title">Limites</h2>
        </div>
        {thresholds.data && <ThresholdsForm thresholds={thresholds.data} />}
      </section>

      <footer className="footer muted">
        <p>
          Projeto de portfólio de <strong>Naiara Bedin</strong>
        </p>
        <nav aria-label="Autora e projeto" className="footer__links">
          {AUTHOR_LINKS.map(({ label, href }) => (
            <a key={label} href={href} target="_blank" rel="noopener noreferrer">
              {label}
            </a>
          ))}
          <a href="/docs">API (Swagger)</a>
        </nav>
      </footer>
    </div>
  );
}
