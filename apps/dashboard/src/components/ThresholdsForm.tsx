import type { ThresholdDto } from '@iot/shared';
import { useState, type FormEvent } from 'react';
import { useSaveThreshold } from '../api/queries';
import { describeError } from '../lib/errors';
import { SENSOR_LABELS } from '../lib/format';

const toInput = (value: number | null) => (value === null ? '' : String(value));
const fromInput = (value: string) => (value.trim() === '' ? null : Number(value.replace(',', '.')));

/** Checks the fields before calling the API, so mistakes get a message right away. */
export function validateThreshold(min: number | null, max: number | null): string | null {
  if ((min !== null && Number.isNaN(min)) || (max !== null && Number.isNaN(max))) {
    return 'Use apenas números, como 27,5.';
  }
  if (min !== null && max !== null && min > max) {
    return 'O mínimo precisa ser menor ou igual ao máximo.';
  }
  return null;
}

function ThresholdRow({ threshold }: { threshold: ThresholdDto }) {
  const save = useSaveThreshold();
  const [min, setMin] = useState(toInput(threshold.min));
  const [max, setMax] = useState(toInput(threshold.max));
  const [invalid, setInvalid] = useState<string | null>(null);
  const isDoor = threshold.kind === 'door';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const values = { min: fromInput(min), max: fromInput(max) };
    const problem = validateThreshold(values.min, values.max);
    setInvalid(problem);
    if (problem) return;
    save.mutate({ kind: threshold.kind, ...values });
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
      {(invalid ?? save.isError) && (
        <p className="form-error" role="alert">
          {invalid ?? describeError(save.error)}
        </p>
      )}
      {!invalid && save.isSuccess && !save.isPending && (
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
