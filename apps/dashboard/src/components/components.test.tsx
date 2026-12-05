// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import type { AlertDto, DeviceSummary, SeriesPoint } from '@iot/shared';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderWithClient, stubFetch } from '../test/utils';
import { AlertsPanel } from './AlertsPanel';
import { DeviceCards } from './DeviceCards';
import { SensorChart, toChartPoints } from './SensorChart';
import { ThresholdsForm } from './ThresholdsForm';

beforeAll(() => {
  // Recharts measures its container; jsdom has no layout.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
});

const now = Date.parse('2026-01-01T12:00:10Z');

const device: DeviceSummary = {
  id: 'greenhouse-01',
  firstSeenAt: '2026-01-01T11:00:00.000Z',
  lastSeenAt: '2026-01-01T12:00:00.000Z',
  latest: {
    temperature: { value: 31.2, measuredAt: '2026-01-01T12:00:00.000Z' },
    humidity: { value: 70, measuredAt: '2026-01-01T12:00:00.000Z' },
  },
};

const alert: AlertDto = {
  id: '3',
  deviceId: 'greenhouse-01',
  kind: 'temperature',
  level: 'above',
  limit: 30,
  value: 31.2,
  startedAt: '2026-01-01T11:58:00.000Z',
  endedAt: null,
};

describe('DeviceCards', () => {
  it('shows the latest values and marks the sensor in alert with text, not color alone', () => {
    render(<DeviceCards devices={[device]} activeAlerts={[alert]} now={now} />);

    const card = screen.getByRole('article', { name: 'Estufa' });
    expect(within(card).getByText('há 10 s')).toBeInTheDocument();
    expect(within(card).getByText('70 %')).toBeInTheDocument();
    expect(within(card).getByText('—')).toBeInTheDocument(); // door never reported
    const temperature = within(card).getByText('Temperatura').parentElement as HTMLElement;
    expect(temperature).toHaveClass('value--alert');
    expect(within(temperature).getByText('acima')).toBeInTheDocument();
  });

  it('explains when there are no devices yet', () => {
    render(<DeviceCards devices={[]} activeAlerts={[]} now={now} />);
    expect(screen.getByText('Nenhum dispositivo enviou leituras ainda.')).toBeInTheDocument();
  });
});

describe('AlertsPanel', () => {
  it('lists open alerts and recently closed ones', () => {
    const closed = {
      ...alert,
      id: '2',
      kind: 'door' as const,
      limit: 0,
      value: 1,
      startedAt: '2026-01-01T11:50:00.000Z',
      endedAt: '2026-01-01T11:50:45.000Z',
    };
    render(<AlertsPanel active={[alert]} recent={[closed]} now={now} />);

    expect(screen.getByText('Temperatura acima de 30 °C')).toBeInTheDocument();
    expect(screen.getByText(/Estufa · valor 31,2 °C · desde 2 min/)).toBeInTheDocument();
    expect(screen.getByText('Porta aberta')).toBeInTheDocument();
    expect(screen.getByText(/durou 45 s/)).toBeInTheDocument();
  });

  it('shows no value for a door alert, only where and since when', () => {
    const door = {
      ...alert,
      kind: 'door' as const,
      limit: 0,
      value: 1,
      startedAt: '2026-01-01T12:00:08.000Z',
    };
    render(<AlertsPanel active={[door]} recent={[]} now={now} />);
    expect(screen.getByText('Estufa · agora')).toBeInTheDocument();
  });

  it('says when everything is fine', () => {
    render(<AlertsPanel active={[]} recent={[]} now={now} />);
    expect(screen.getByText('Nenhum alerta aberto')).toBeInTheDocument();
  });
});

describe('SensorChart', () => {
  const series: SeriesPoint[] = [
    { bucket: '2026-01-01T12:00:00.000Z', avg: 24.5, min: 24, max: 25, count: 6 },
    { bucket: '2026-01-01T12:00:10.000Z', avg: 26, min: 25.5, max: 26.4, count: 6 },
  ];

  it('maps the series to points with a min-max band', () => {
    expect(toChartPoints(series)[1]).toEqual({
      t: Date.parse('2026-01-01T12:00:10.000Z'),
      avg: 26,
      band: [25.5, 26.4],
    });
  });

  it('offers the same data as a table', async () => {
    render(
      <SensorChart
        kind="temperature"
        series={series}
        threshold={{ kind: 'temperature', min: 10, max: 30 }}
        from={now - 60_000}
        to={now}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Ver como tabela' }));

    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(within(rows[1] as HTMLElement).getByText('26 °C')).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText('26,4 °C')).toBeInTheDocument();
  });

  it('shows an empty state without data', () => {
    render(<SensorChart kind="humidity" series={[]} threshold={undefined} from={0} to={1} />);
    expect(screen.getByText('Sem leituras nesse período.')).toBeInTheDocument();
  });
});

describe('ThresholdsForm', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('saves a threshold, with an empty field meaning no bound', async () => {
    const put = vi.fn((init?: RequestInit) => ({
      kind: 'temperature',
      ...JSON.parse(String(init?.body)),
    }));
    vi.stubGlobal('fetch', stubFetch({ '/v1/thresholds/temperature': put }));
    renderWithClient(<ThresholdsForm thresholds={[{ kind: 'temperature', min: 10, max: 30 }]} />);

    const form = screen.getByRole('form', { name: 'Limites de Temperatura' });
    await userEvent.clear(within(form).getByLabelText('Mín.'));
    await userEvent.clear(within(form).getByLabelText('Máx.'));
    await userEvent.type(within(form).getByLabelText('Máx.'), '27,5');
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar' }));

    expect(await within(form).findByText('Salvo.')).toBeInTheDocument();
    expect(JSON.parse(String(put.mock.calls[0]?.[0]?.body))).toEqual({ min: null, max: 27.5 });
  });

  it('checks min and max before calling the API, in Portuguese', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    renderWithClient(<ThresholdsForm thresholds={[{ kind: 'humidity', min: 30, max: 80 }]} />);

    await userEvent.clear(screen.getByLabelText('Mín.'));
    await userEvent.type(screen.getByLabelText('Mín.'), '90');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'O mínimo precisa ser menor ou igual ao máximo.',
    );

    await userEvent.clear(screen.getByLabelText('Mín.'));
    await userEvent.type(screen.getByLabelText('Mín.'), 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Use apenas números, como 27,5.');

    expect(fetch).not.toHaveBeenCalled();
  });

  it('shows API errors in Portuguese', async () => {
    vi.stubGlobal(
      'fetch',
      stubFetch({
        '/v1/thresholds/humidity': new Response(
          JSON.stringify({
            statusCode: 400,
            error: 'Bad Request',
            message: 'min must be less than or equal to max',
          }),
          { status: 400 },
        ),
      }),
    );
    renderWithClient(<ThresholdsForm thresholds={[{ kind: 'humidity', min: 30, max: 80 }]} />);

    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'O mínimo precisa ser menor ou igual ao máximo.',
    );
  });

  it('has no inputs for the door, only an explanation', () => {
    renderWithClient(<ThresholdsForm thresholds={[{ kind: 'door', min: null, max: 0 }]} />);
    expect(screen.getByText('Alerta quando a porta abre')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});
