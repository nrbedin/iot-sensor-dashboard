// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { FakeMediaQuery, FakeWebSocket, renderWithClient, stubFetch } from './test/utils';

beforeEach(() => {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  new FakeMediaQuery(false).install();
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
  vi.unstubAllGlobals();
});

it('loads devices, alerts and thresholds from the API', async () => {
  vi.stubGlobal(
    'fetch',
    stubFetch({
      '/v1/devices': [
        {
          id: 'server-room-01',
          firstSeenAt: new Date().toISOString(),
          lastSeenAt: new Date().toISOString(),
          latest: { temperature: { value: 21, measuredAt: new Date().toISOString() } },
        },
      ],
      '/v1/alerts?active=true': [],
      '/v1/alerts?active=false': [],
      '/v1/thresholds': [{ kind: 'temperature', min: 10, max: 30 }],
      '/v1/readings/series': [],
    }),
  );

  renderWithClient(<App />);

  expect(await screen.findByRole('article', { name: 'Sala de servidores' })).toBeInTheDocument();
  expect(screen.getByText('21 °C')).toBeInTheDocument();
  expect(await screen.findByText('Nenhum alerta aberto')).toBeInTheDocument();
  expect(await screen.findByRole('form', { name: 'Limites de Temperatura' })).toBeInTheDocument();
  expect(screen.getByRole('status', { name: '' })).toHaveTextContent('Conectando…');

  const footer = screen.getByRole('navigation', { name: 'Autora e projeto' });
  expect(within(footer).getByRole('link', { name: 'Código-fonte' })).toHaveAttribute(
    'href',
    'https://github.com/nrbedin/iot-sensor-dashboard',
  );
  expect(within(footer).getByRole('link', { name: 'LinkedIn' })).toHaveAttribute(
    'href',
    'https://www.linkedin.com/in/naiara-bedin',
  );
  expect(screen.getByText('Naiara Bedin')).toBeInTheDocument();
});

it('tells the user when the API is unreachable', async () => {
  vi.stubGlobal('fetch', stubFetch({ '/v1/devices': new Response('down', { status: 503 }) }));
  renderWithClient(<App />);
  expect(
    await screen.findByText(
      'Não foi possível carregar os dispositivos. A API teve um problema. Tente de novo em instantes.',
    ),
  ).toBeInTheDocument();
});
