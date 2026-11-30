/** A dependency the API needs to serve traffic (database, broker...). */
export interface HealthCheck {
  name: string;
  /** Resolves when the dependency is healthy; rejects with the reason otherwise. */
  check(): Promise<void>;
}

export type HealthStatus = 'ok' | 'error';

export interface CheckResult {
  status: HealthStatus;
  durationMs: number;
  error?: string;
}

export interface ReadinessReport {
  status: HealthStatus;
  checks: Record<string, CheckResult>;
}

export interface LivenessReport {
  status: 'ok';
  uptimeSeconds: number;
}

export interface HealthServiceOptions {
  /** Max time a single check may take before it counts as failed. */
  timeoutMs?: number;
  /** Monotonic clock in milliseconds; injectable for tests. */
  now?: () => number;
}

class TimeoutError extends Error {}

function withTimeout(promise: Promise<void>, ms: number): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(`timed out after ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export class HealthService {
  private readonly startedAt: number;
  private readonly timeoutMs: number;
  private readonly now: () => number;

  constructor(
    private readonly checks: readonly HealthCheck[],
    options: HealthServiceOptions = {},
  ) {
    this.timeoutMs = options.timeoutMs ?? 2000;
    this.now = options.now ?? (() => performance.now());
    this.startedAt = this.now();
  }

  /** The process is up. Never touches dependencies. */
  live(): LivenessReport {
    return { status: 'ok', uptimeSeconds: Math.floor((this.now() - this.startedAt) / 1000) };
  }

  /** Runs every check in parallel; the API is ready only if all of them pass. */
  async ready(): Promise<ReadinessReport> {
    const entries = await Promise.all(
      this.checks.map(async ({ name, check }): Promise<[string, CheckResult]> => {
        const start = this.now();
        try {
          await withTimeout(check(), this.timeoutMs);
          return [name, { status: 'ok', durationMs: Math.round(this.now() - start) }];
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          return [
            name,
            { status: 'error', durationMs: Math.round(this.now() - start), error: message },
          ];
        }
      }),
    );
    const checks = Object.fromEntries(entries);
    const status = entries.every(([, result]) => result.status === 'ok') ? 'ok' : 'error';
    return { status, checks };
  }
}
