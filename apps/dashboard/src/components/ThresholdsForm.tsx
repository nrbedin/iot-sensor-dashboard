import type { ThresholdDto } from '@iot/shared';
import { useState, type FormEvent } from 'react';
import { useSaveThreshold } from '../api/queries';
import { SENSOR_LABELS } from '../lib/format';

const toInput = (value: number | null) => (value === null ? '' : String(value));
const fromInput = (value: string) => (value.trim() === '' ? null : Number(value.replace(',', '.')));

function ThresholdRow({ threshold }: { threshold: ThresholdDto }) {
  const save = useSaveThreshold();
  const [min, setMin] = useState(toInput(threshold.min));
  const [max, setMax] = useState(toInput(threshold.max));
  const isDoor = threshold.kind === 'door';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({ kind: threshold.kind, min: fromInput(min), max: fromInput(max) });
  };

  return (
    <form
      className="threshold"
      onSubmit={submit}
      aria-label={`Limites de ${SENSOR_LABELS[threshold.kind]}`}
    >
      <span className="threshold__name">{SENSOR_LABELS[threshold.kind]}</span>
      {isDoor ? (
        <span className="muted threshold__note">Alerta quando a porta abre</span>
      ) : (
        <>
          <label>
            Mín.
            <input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} />
          </label>
          <label>
            Máx.
            <input inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} />
          </label>
          <button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Salvando…' : 'Salvar'}
          </button>
        </>
      )}
      {save.isError && (
        <p className="form-error" role="alert">
          {save.error.message}
        </p>
      )}
      {save.isSuccess && !save.isPending && (
        <p className="muted" role="status">
          Salvo.
        </p>
      )}
    </form>
  );
}

export function ThresholdsForm({ thresholds }: { thresholds: ThresholdDto[] }) {
  return (
    <div className="thresholds">
      {thresholds.map((t) => (
        <ThresholdRow key={t.kind} threshold={t} />
      ))}
      <p className="muted">
        Vale a partir da próxima leitura. Deixe em branco para não ter limite.
      </p>
    </div>
  );
}
