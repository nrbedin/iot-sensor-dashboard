# iot-sensor-dashboard

🇧🇷 [Português](README.md) · 🇺🇸 English

[![CI](https://github.com/nrbedin/iot-sensor-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/nrbedin/iot-sensor-dashboard/actions/workflows/ci.yml)

Simulated IoT sensors publishing readings over **MQTT**, a **Fastify API** that
stores and serves them (REST, WebSocket and Swagger/OpenAPI) and a **React
dashboard** with charts, history and threshold alerts. Everything starts with one
command: `npm run dev:all` (no Docker) or `docker compose up`.

> Portfolio project. The scenario (a greenhouse and a server room) and all data
> are fictional and produced by the simulator.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/dashboard-dark.png" />
  <img alt="Dashboard with live values, the temperature chart with its thresholds and the alerts list" src="docs/dashboard.png" />
</picture>

## Highlights

- **Idempotent ingestion**: redelivered MQTT messages never duplicate readings
  (unique index + `skipDuplicates`), and out-of-order readings never move
  "last seen" backwards.
- **Alerts per episode**, not per reading: a pure rule decides to open, close
  or switch sides, and a partial unique index prevents two open alerts for the
  same sensor.
- **One schema for everything** in the API: TypeBox validates, serializes,
  produces the types and the OpenAPI document.
- **Tests against a real database**: one PostgreSQL database per test file, in
  parallel, in a non-UTC time zone to catch time bugs (one was found and fixed
  that way).
- **Runs anywhere**: no Docker needed day to day, Docker for whoever prefers
  it, and CI starts the whole compose and tests the running system.

## Status

Version **0.1.0**: steps 1 to 7 done, built one per PR. The optional ones are
left for future versions. See the [CHANGELOG](CHANGELOG.md).

| Step | Content                                                                         | Status |
| ---- | ------------------------------------------------------------------------------- | ------ |
| 1    | Monorepo, TypeScript, ESLint, Prettier, Vitest, CI and shared domain            | ✅     |
| 2    | Simulator: fictional devices publishing to MQTT                                 | ✅     |
| 3    | Layered Fastify API: health check, structured logs and Swagger/OpenAPI          | ✅     |
| 4    | MQTT ingestion and PostgreSQL persistence with Prisma                           | ✅     |
| 5    | Readings and alerts REST, real-time WebSocket                                   | ✅     |
| 6    | React dashboard: charts, history and alerts                                     | ✅     |
| 7    | One command for everything: `npm run dev:all` and CI-tested `docker compose up` | ✅     |
| 8    | Optional: logs in OpenObserve                                                   | 🔜     |
| 9    | Optional: Flutter app using the same API                                        | 🔜     |

## Architecture

```text
 simulator ──MQTT──▶ Mosquitto ──MQTT──▶ Fastify API ──▶ PostgreSQL
                                           │
                               REST · WebSocket · OpenAPI
                                           │
                                           ▼
                                    React dashboard
```

## Layout

```text
packages/shared   domain types and rules (sensors, readings, topics, thresholds)
apps/worker       simulator that publishes readings to MQTT
apps/api          Fastify API (MQTT ingestion, PostgreSQL, REST, OpenAPI)
scripts/          dev:all, local PostgreSQL and broker, smoke test
docker/           nginx and Mosquitto for compose
test/             database setup for tests
apps/dashboard    React dashboard (Vite, TanStack Query, Recharts)
```

## MQTT contract

Each reading is published with QoS 1 to `sensors/{deviceId}/{kind}`, as JSON
validated by `parseReading` from `@iot/shared`:

```json
{
  "deviceId": "greenhouse-01",
  "kind": "temperature",
  "value": 24.3,
  "measuredAt": "2026-01-01T12:00:00.000Z"
}
```

`kind` is `temperature` (°C), `humidity` (%) or `door` (`1` open, `0` closed).

## Simulator

The worker simulates two fictional devices, `greenhouse-01` and
`server-room-01`. Temperature and humidity drift around a normal value, with
rare spikes that trigger alerts; the door opens and closes at random. The same
seed always produces the same sequence of readings.

| Variable              | Default                 | Description                       |
| --------------------- | ----------------------- | --------------------------------- |
| `MQTT_URL`            | `mqtt://localhost:1883` | broker address                    |
| `PUBLISH_INTERVAL_MS` | `2000`                  | interval between readings (≥ 100) |
| `SIM_SEED`            | random                  | seed to replay a run              |
| `LOG_LEVEL`           | `info`                  | JSON log level (pino)             |

```bash
npm run dev -w @iot/worker   # needs an MQTT broker running
```

## API

Fastify with TypeBox: one schema validates input, serializes output, produces
the TypeScript types and the OpenAPI 3.1 document.

```text
apps/api/src
├── server.ts            starts the server and handles SIGINT/SIGTERM
├── app.ts               buildApp(): builds the app without listening (tests use inject)
├── container.ts         creates repositories and services once
├── events.ts            EventBus: ingestion and alerts → WebSocket clients
├── config.ts            validated environment variables
├── infra/               Prisma (PostgreSQL), database and MQTT health checks
├── schemas.ts           shared schemas (ErrorResponse, SensorKind)
├── plugins/             error handling and Swagger
└── modules/
    ├── alerts/          alert rule (pure function), AlertService, thresholds
    ├── devices/         devices with the latest value of each sensor
    ├── health/          routes, schemas and HealthService (injectable checks)
    ├── ingestion/       ReadingIngestor: subscribes to MQTT, validates, stores in batches
    ├── readings/        repository, queries and aggregated series
    ├── sensors/         sensor kind catalog
    └── stream/          real-time WebSocket
```

| Method | Route                   | Description                                                         |
| ------ | ----------------------- | ------------------------------------------------------------------- |
| GET    | `/health/live`          | the process is up (does not touch dependencies)                     |
| GET    | `/health/ready`         | checks dependencies; `503` if any of them fails                     |
| GET    | `/v1/sensor-kinds`      | sensor kinds and units                                              |
| GET    | `/v1/devices`           | devices and the latest value of each sensor                         |
| GET    | `/v1/readings`          | readings, filtered by `deviceId`, `kind`, `from`, `to`, `limit`     |
| GET    | `/v1/readings/series`   | average, min, max and count per bucket (`bucketSeconds`)            |
| GET    | `/v1/alerts`            | alerts, newest first; `active=true` for open ones only              |
| GET    | `/v1/thresholds`        | thresholds per sensor kind                                          |
| PUT    | `/v1/thresholds/{kind}` | changes a threshold (`{ "min": 10, "max": 28 }`, `null` = no bound) |
| WS     | `/v1/stream`            | real-time events (see below)                                        |
| GET    | `/docs`                 | Swagger UI (the OpenAPI document is at `/docs/json`)                |

- **Logs**: structured JSON (pino) with a `reqId` on every line; a client
  `x-request-id` is reused and always echoed in the response.
- **Errors**: always `{ statusCode, error, message }`; 5xx errors are logged
  and answered with a generic message.

| Variable       | Default                                    | Description      |
| -------------- | ------------------------------------------ | ---------------- |
| `HOST`         | `0.0.0.0`                                  | listen interface |
| `PORT`         | `3000`                                     | HTTP port        |
| `LOG_LEVEL`    | `info`                                     | log level        |
| `DATABASE_URL` | `postgresql://iot:iot@localhost:54329/iot` | PostgreSQL       |
| `MQTT_URL`     | `mqtt://localhost:1883`                    | MQTT broker      |

```bash
npm run dev -w @iot/api   # http://localhost:3000/docs
```

## Ingestion and database

`ReadingIngestor` subscribes to `sensors/+/+` with QoS 1, validates every
message (JSON, fields, and a topic that matches the payload) and stores readings
in batches (every 500 ms or 100 readings). Invalid messages are dropped with a
log warning.

- **Idempotent**: a unique index on `(device_id, kind, measured_at)` makes an
  MQTT redelivery a no-op instead of a duplicate.
- **Devices**: created on their first reading; `last_seen_at` never moves
  backwards, even with out-of-order messages.
- **Time zones**: the database session is pinned to UTC, and tests run against
  a database set to `America/Sao_Paulo` to prove the stored instant is right.
- **Resilient**: the API starts even if the broker is down; `/health/ready`
  answers `503` until it is back.

### Alerts and real time

Every new reading goes through the threshold of its sensor kind. Out of range,
an alert opens; back in range, it closes. While the sensor stays out, nothing
repeats: **one alert per episode**, not one per reading.

| Sensor        | Default     | Note                               |
| ------------- | ----------- | ---------------------------------- |
| `temperature` | 10 to 30 °C |                                    |
| `humidity`    | 30 to 80 %  |                                    |
| `door`        | max `0`     | an open door (`1`) raises an alert |

- The decision (open, close, switch sides or nothing) is a pure function,
  `decideAlert`, tested case by case.
- `AlertService` keeps thresholds and open alerts in memory and only hits the
  database when an alert opens or closes. Late readings are ignored.
- A partial unique index (`WHERE ended_at IS NULL`) makes the database refuse a
  second open alert for the same sensor.

The WebSocket at `/v1/stream` sends JSON:

```json
{ "type": "reading", "data": { "deviceId": "greenhouse-01", "kind": "temperature", "value": 31.1, "measuredAt": "..." } }
{ "type": "alert.opened", "data": { "id": "3", "level": "above", "limit": 30, "value": 31.1, "endedAt": null, "...": "..." } }
{ "type": "alert.closed", "data": { "id": "3", "endedAt": "...", "...": "..." } }
```

The types of these responses (`DeviceSummary`, `AlertDto`, `StreamEvent`...)
live in `@iot/shared`, so the dashboard uses the same ones.

### Local PostgreSQL, nothing to install

```bash
npm run db            # starts PostgreSQL 17 and applies migrations; Ctrl+C stops it
npm run db -- reset   # deletes the local data and starts from scratch
```

Uses the [`embedded-postgres`](https://github.com/leinelissen/embedded-postgres)
package (official PostgreSQL binaries). Data lives in `.data/postgres`, outside
git. Connection: `postgresql://iot:iot@localhost:54329/iot`.

Prisma migrations: `npm run migrate:dev -w @iot/api` creates a new one from
`schema.prisma`.

### Tests with a database

`npm test` starts a throwaway PostgreSQL by itself, migrates a template database
and clones one database per test file, so files run in parallel without
interfering. In CI, PostgreSQL is a GitHub Actions service
(`TEST_DATABASE_URL`).

## Dashboard

React 19 + Vite. Data comes from the API on the same origin (`/v1/...`): Vite
proxies it in development, WebSocket included, so no CORS is needed.

- **Live**: the `useStream` hook subscribes to `/v1/stream` and applies each
  event to the TanStack Query cache; cards and alerts change without reloading.
  If the connection drops it reconnects with growing delays (1 s, 2 s, 4 s...
  up to 10 s) and shows the state at the top.
- **Chart**: average per bucket with the min-max band and threshold lines, for
  15 min, 1 h, 6 h or 24 h (aggregated series from the API). It has a tooltip
  and a table view with the same data.
- **Alerts**: open and recently closed, always with an icon and text, never
  color alone.
- **Thresholds**: editable on the page (`PUT /v1/thresholds/{kind}`); API
  errors are shown as returned.
- Light and dark themes: follows the system by default, and the **Sistema / Claro / Escuro**
  (System / Light / Dark) switch in the header forces one (the choice is saved in the
  browser). Layout that fits a phone.
- Response types come from `@iot/shared`, the same ones the API uses.

The interface is in Brazilian Portuguese.

## Running locally

Requires Node 24 (see `.nvmrc`). No Docker or installed PostgreSQL needed.

```bash
npm install
npm run check   # formatting, lint, types and tests
```

To start the whole system in one terminal (database, broker, API, simulator
and dashboard), without Docker:

```bash
npm run dev:all   # dashboard at http://localhost:5173 · API at http://localhost:3000/docs
```

To see a door alert right away, with the system running, in another terminal:

```bash
npm run door -- greenhouse-01 open     # door held open: the alert opens
npm run door -- greenhouse-01 closed   # door held closed: the alert closes
npm run door -- greenhouse-01 auto     # back to opening and closing at random
```

The same works for `server-room-01`. The command publishes to
`simulator/{deviceId}/door`, which the simulator listens to.

Ctrl+C stops everything. Each part also runs on its own: `npm run db`,
`npm run broker`, `npm run dev -w @iot/api`, `npm run dev -w @iot/worker` and
`npm run dev -w @iot/dashboard`.

### With Docker

```bash
docker compose up --build   # dashboard at http://localhost:8080 · API at http://localhost:3000/docs
```

Starts PostgreSQL 17, Mosquitto, the migrations (a job that runs and exits), the
API, the simulator and the dashboard on nginx, which also proxies the API and
the WebSocket. A single `Dockerfile` has one target per service; runtime images
carry production dependencies only and run as non-root.

CI starts this same compose on every PR and runs `scripts/smoke.mjs`, which
checks the dashboard, the health check, readings arriving from both devices,
the OpenAPI document and the WebSocket. The script works against any instance:
`node scripts/smoke.mjs http://localhost:5173`.

| Script              | What it does                 |
| ------------------- | ---------------------------- |
| `npm test`          | tests with Vitest            |
| `npm run lint`      | ESLint                       |
| `npm run typecheck` | `tsc -b` across all packages |
| `npm run format`    | formats with Prettier        |
| `npm run check`     | all of the above, as in CI   |

## License

[MIT](LICENSE)

## Author

**Naiara Bedin**: software developer.

- Portfolio: [nrbedin.github.io](https://nrbedin.github.io)
- LinkedIn: [linkedin.com/in/naiara-bedin](https://www.linkedin.com/in/naiara-bedin)
- GitHub: [@nrbedin](https://github.com/nrbedin)
