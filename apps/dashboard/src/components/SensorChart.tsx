import type { SensorKind, SeriesPoint, ThresholdDto } from '@iot/shared';
import { useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatTime, formatValue } from '../lib/format';

export interface ChartPoint {
  t: number;
  avg: number;
  band: [number, number];
}

export const toChartPoints = (series: SeriesPoint[]): ChartPoint[] =>
  series.map((p) => ({ t: Date.parse(p.bucket), avg: p.avg, band: [p.min, p.max] }));

interface Props {
  kind: Exclude<SensorKind, 'door'>;
  series: SeriesPoint[];
  threshold: ThresholdDto | undefined;
  from: number;
  to: number;
}

function ChartTooltip({
  active,
  payload,
  kind,
}: {
  active?: boolean;
  payload?: { payload: ChartPoint }[];
  kind: Props['kind'];
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="tooltip">
      <div className="tooltip__time">{formatTime(point.t)}</div>
      <div>
        Média <strong>{formatValue(kind, point.avg)}</strong>
      </div>
      <div className="muted">
        {formatValue(kind, point.band[0])} a {formatValue(kind, point.band[1])}
      </div>
    </div>
  );
}

export function SensorChart({ kind, series, threshold, from, to }: Props) {
  const [showTable, setShowTable] = useState(false);
  const points = toChartPoints(series);

  if (points.length === 0) {
    return <p className="empty">Sem leituras nesse período.</p>;
  }

  return (
    <figure className="chart">
      <div className="chart__plot">
        <ResponsiveContainer width="100%" height={280}>
          <ComposedChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis
              dataKey="t"
              type="number"
              domain={[from, to]}
              scale="time"
              tickFormatter={(t: number) => formatTime(t).slice(0, 5)}
              stroke="var(--axis)"
              tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
              minTickGap={40}
            />
            <YAxis
              width={48}
              domain={['auto', 'auto']}
              stroke="var(--axis)"
              tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
              tickFormatter={(v: number) => String(Math.round(v))}
            />
            <Tooltip
              content={<ChartTooltip kind={kind} />}
              cursor={{ stroke: 'var(--axis)', strokeWidth: 1 }}
            />
            {/* Min-max band behind the average line. */}
            <Area
              dataKey="band"
              stroke="none"
              fill="var(--band)"
              isAnimationActive={false}
              activeDot={false}
            />
            <Line
              dataKey="avg"
              stroke="var(--series-1)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, stroke: 'var(--surface-1)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
            {threshold?.max != null && (
              <ReferenceLine
                y={threshold.max}
                stroke="var(--text-secondary)"
                strokeDasharray="4 4"
                label={{
                  value: `máx. ${formatValue(kind, threshold.max)}`,
                  position: 'insideTopRight',
                  fill: 'var(--text-secondary)',
                  fontSize: 12,
                }}
                ifOverflow="extendDomain"
              />
            )}
            {threshold?.min != null && (
              <ReferenceLine
                y={threshold.min}
                stroke="var(--text-secondary)"
                strokeDasharray="4 4"
                label={{
                  value: `mín. ${formatValue(kind, threshold.min)}`,
                  position: 'insideBottomRight',
                  fill: 'var(--text-secondary)',
                  fontSize: 12,
                }}
                ifOverflow="extendDomain"
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="chart__caption">
        <span className="muted">Linha: média do intervalo. Faixa: mínimo e máximo.</span>
        <button type="button" className="link" onClick={() => setShowTable((v) => !v)}>
          {showTable ? 'Esconder tabela' : 'Ver como tabela'}
        </button>
      </figcaption>
      {showTable && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Horário</th>
                <th scope="col">Média</th>
                <th scope="col">Mínimo</th>
                <th scope="col">Máximo</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.t}>
                  <td>{formatTime(p.t)}</td>
                  <td>{formatValue(kind, p.avg)}</td>
                  <td>{formatValue(kind, p.band[0])}</td>
                  <td>{formatValue(kind, p.band[1])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </figure>
  );
}
