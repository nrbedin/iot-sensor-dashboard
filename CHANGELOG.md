# Changelog

## 0.2.0 - 2026-12-05

### Added

- Dashboard theme switch (System / Light / Dark) in the header. "System"
  follows the operating system live; a forced choice is saved in
  `localStorage` and applied before the first paint, so there is no flash.
- README screenshot in both themes, matching the reader's GitHub theme.
- `npm run door -- <device> <open|closed|auto>` to open or close a simulated
  door on demand.
- Author credit in the dashboard footer and in the OpenAPI document.

### Fixed

- Swagger UI keeps its own logo and title.
- Dashboard error messages are in Portuguese.

## 0.1.0 - 2026-12-01

First release.

### Simulator (`apps/worker`)

- Two fictional devices, `greenhouse-01` and `server-room-01`, with
  temperature, humidity and door sensors, published over MQTT to
  `sensors/{deviceId}/{kind}` with QoS 1.
- Mean-reverting random walk with rare spikes; seeded (`SIM_SEED`) so a run
  can be replayed.

### API (`apps/api`)

- Fastify in layers, TypeBox schemas driving validation, serialization, types
  and the OpenAPI 3.1 document (Swagger UI at `/docs`).
- Liveness and readiness probes; readiness checks PostgreSQL and the broker.
- Structured pino logs with request ids; uniform error body.
- MQTT ingestion in batches into PostgreSQL with Prisma 7: idempotent on
  redelivery, devices registered on their first reading.
- Endpoints for devices, readings, aggregated series (`date_bin`), alerts and
  thresholds.
- Alerts per episode: opened when a reading leaves its threshold, closed when
  it comes back; one open alert per sensor enforced by a partial unique index.
- WebSocket stream at `/v1/stream` with readings and alert events.

### Dashboard (`apps/dashboard`)

- React 19 + Vite + TanStack Query + Recharts, in Brazilian Portuguese.
- Live device cards, chart with average, min-max band and threshold lines,
  table view, open and recent alerts, editable thresholds.
- Light and dark themes; fits a phone.

### Running it

- `npm run dev:all` starts everything without Docker (embedded PostgreSQL 17
  and an in-process MQTT broker).
- `docker compose up --build`: PostgreSQL, Mosquitto, migrations, API,
  simulator and the dashboard behind nginx.

### Quality

- 216 tests (Vitest), including PostgreSQL-backed tests with one database per
  file and an end-to-end MQTT → PostgreSQL test.
- CI: format, lint, typecheck, tests, build, and the whole compose started and
  smoke-tested.
