import type { AlertDto } from '@iot/shared';
import {
  deviceLabel,
  formatAgo,
  formatDuration,
  formatTime,
  formatValue,
  SENSOR_LABELS,
} from '../lib/format';

const describe = (alert: AlertDto) =>
  alert.kind === 'door'
    ? 'Porta aberta'
    : `${SENSOR_LABELS[alert.kind]} ${alert.level === 'above' ? 'acima de' : 'abaixo de'} ${formatValue(alert.kind, alert.limit)}`;

interface Props {
  active: AlertDto[];
  recent: AlertDto[];
  now: number;
}

export function AlertsPanel({ active, recent, now }: Props) {
  return (
    <div className="alerts">
      <h3>Abertos agora</h3>
      {active.length === 0 ? (
        <p className="ok-line">
          <span aria-hidden="true">✓</span> Nenhum alerta aberto
        </p>
      ) : (
        <ul className="alert-list">
          {active.map((alert) => (
            <li key={alert.id} className="alert-item alert-item--open">
              <span className="alert-item__icon" aria-hidden="true">
                !
              </span>
              <div>
                <strong>{describe(alert)}</strong>
                <div className="muted">
                  {deviceLabel(alert.deviceId)}
                  {alert.kind !== 'door' &&
                    ` · valor ${formatValue(alert.kind, alert.value)}`} ·{' '}
                  {formatAgo(alert.startedAt, now) === 'agora'
                    ? 'agora'
                    : `desde ${formatAgo(alert.startedAt, now).replace('há ', '')}`}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <h3>Encerrados recentemente</h3>
      {recent.length === 0 ? (
        <p className="muted">Nada por aqui ainda.</p>
      ) : (
        <ul className="alert-list">
          {recent.map((alert) => (
            <li key={alert.id} className="alert-item">
              <div>
                <span>{describe(alert)}</span>
                <div className="muted">
                  {deviceLabel(alert.deviceId)} · {formatTime(alert.startedAt)} · durou{' '}
                  {formatDuration(alert.startedAt, alert.endedAt ?? alert.startedAt)}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
