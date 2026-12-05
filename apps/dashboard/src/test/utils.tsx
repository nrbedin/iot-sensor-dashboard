import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';

export function renderWithClient(ui: ReactElement, client = newClient()) {
  return { client, ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>) };
}

export const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

/** A fetch stub answering by path prefix. */
export function stubFetch(routes: Record<string, unknown>) {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const key = Object.keys(routes)
      .sort((a, b) => b.length - a.length)
      .find((path) => url.startsWith(path));
    if (key === undefined) return new Response('{}', { status: 404 });
    const value = routes[key];
    const body =
      typeof value === 'function' ? (value as (i?: RequestInit) => unknown)(init) : value;
    if (body instanceof Response) return body;
    return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
  };
}

/** Minimal WebSocket double: tests drive open, message and close by hand. */
export class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((message: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  closed = false;

  constructor(readonly url: string) {
    FakeWebSocket.instances.push(this);
  }

  open() {
    this.onopen?.();
  }

  send(event: unknown) {
    this.onmessage?.({ data: JSON.stringify(event) });
  }

  drop() {
    this.onclose?.();
  }

  close() {
    this.closed = true;
  }
}

/** matchMedia double for one query; tests flip `matches` and fire `change` by hand. */
export class FakeMediaQuery {
  private listeners = new Set<() => void>();
  constructor(public matches = false) {}

  addEventListener(_type: 'change', listener: () => void) {
    this.listeners.add(listener);
  }

  removeEventListener(_type: 'change', listener: () => void) {
    this.listeners.delete(listener);
  }

  get listenerCount() {
    return this.listeners.size;
  }

  set(matches: boolean) {
    this.matches = matches;
    for (const listener of this.listeners) listener();
  }

  install() {
    vi.stubGlobal('matchMedia', () => this);
    return this;
  }
}
