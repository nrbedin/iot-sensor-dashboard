import type { StreamStatus } from '../stream/useStream';

const LABELS: Record<StreamStatus, string> = {
  live: 'Ao vivo',
  connecting: 'Conectando…',
  offline: 'Sem conexão, tentando de novo',
};

export function StreamBadge({ status }: { status: StreamStatus }) {
  return (
    <span className={`stream-badge stream-badge--${status}`} role="status">
      <span className="stream-badge__dot" aria-hidden="true" />
      {LABELS[status]}
    </span>
  );
}
