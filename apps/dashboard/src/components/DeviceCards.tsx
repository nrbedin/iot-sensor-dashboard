import { SENSOR_KINDS, type AlertDto, type DeviceSummary } from '@iot/shared';
import { deviceLabel, formatAgo, formatValue, SENSOR_LABELS } from '../lib/format';

interface Props {
  devices: DeviceSummary[];
  activeAlerts: AlertDto[];
  now: number;
}

export function DeviceCards({ devices, activeAlerts, now }: Props) {
  if (devices.length === 0) {
    return <p className="empty">Nenhum dispositivo enviou leituras ainda.</p>;
  }
  return (
    <div className="cards">
      {devices.map((device) => (
        <article key={device.id} className="card" aria-labelledby={`device-${device.id}`}>
          <header className="card__header">
            <h2 id={`device-${device.id}`}>{deviceLabel(device.id)}</h2>
            <span className="muted">{formatAgo(device.lastSeenAt, now)}</span>
          </header>
          <dl className="card__values">
            {SENSOR_KINDS.map((kind) => {
              const latest = device.latest[kind];
              const alert = activeAlerts.find((a) => a.deviceId === device.id && a.kind === kind);
              return (
                <div key={kind} className={alert ? 'value value--alert' : 'value'}>
                  <dt>{SENSOR_LABELS[kind]}</dt>
                  <dd>
                    {latest ? formatValue(kind, latest.value) : '—'}
                    {alert && (
                      <span className="alert-tag">
                        <span aria-hidden="true">{alert.level === 'above' ? '▲' : '▼'}</span>
                        {kind === 'door' ? 'alerta' : alert.level === 'above' ? 'acima' : 'abaixo'}
                      </span>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </article>
      ))}
    </div>
  );
}
