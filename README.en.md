# iot-sensor-dashboard

🇧🇷 [Português](README.md) · 🇺🇸 English

[![CI](https://github.com/nrbedin/iot-sensor-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/nrbedin/iot-sensor-dashboard/actions/workflows/ci.yml)

Simulated IoT sensors publishing readings over **MQTT**, a **Fastify API** that
stores and serves them (REST, WebSocket and Swagger/OpenAPI) and a **React
dashboard** with charts, history and threshold alerts. Everything starts with
`docker compose up`.

> Portfolio project. The scenario (a greenhouse and a server room) and all data
> are fictional and produced by the simulator.

## Status

Work in progress, one step per PR.

| Step | Content                                                                 | Status |
| ---- | ----------------------------------------------------------------------- | ------ |
| 1    | Monorepo, TypeScript, ESLint, Prettier, Vitest, CI and shared domain    | ✅     |
| 2    | Simulator: fictional devices publishing to MQTT                         | ✅     |
| 3    | Layered Fastify API: health check, structured logs and Swagger/OpenAPI  | ✅     |
| 4    | MQTT ingestion and PostgreSQL persistence with Prisma                   | ✅     |
| 5    | Readings and alerts REST, real-time WebSocket                           | ⏳     |
| 6    | React dashboard: charts, history and alerts                             | ⏳     |
| 7    | `docker compose up` with broker, database, API, simulator and dashboard | ⏳     |
| 8    | Optional: logs in OpenObserve                                           | ⏳     |
| 9    | Optional: Flutter app using the same API                                | ⏳     |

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
scripts/db.mjs    local PostgreSQL, nothing to install
test/             database setup for tests
apps/             dashboard, in the next steps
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
├── config.ts            validated environment variables
├── infra/               Prisma (PostgreSQL), database and MQTT health checks
├── schemas.ts           shared schemas (ErrorResponse, SensorKind)
├── plugins/             error handling and Swagger
└── modules/
    ├── health/          routes, schemas and HealthService (injectable checks)
    ├── ingestion/       ReadingIngestor: subscribes to MQTT, validates, stores in batches
    ├── readings/        readings repository (Prisma)
    └── sensors/         sensor kind catalog
```

| Method | Route              | Description                                          |
| ------ | ------------------ | ---------------------------------------------------- |
| GET    | `/health/live`     | the process is up (does not touch dependencies)      |
| GET    | `/health/ready`    | checks dependencies; `503` if any of them fails      |
| GET    | `/v1/sensor-kinds` | sensor kinds and units                               |
| GET    | `/docs`            | Swagger UI (the OpenAPI document is at `/docs/json`) |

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

## Running locally

Requires Node 24 (see `.nvmrc`). No Docker or installed PostgreSQL needed.

```bash
npm install
npm run check   # formatting, lint, types and tests
```

To see the whole flow, one command per terminal:

```bash
npm run db                  # local PostgreSQL
npm run broker              # development MQTT broker
npm run dev -w @iot/api     # API at http://localhost:3000/docs
npm run dev -w @iot/worker  # simulator
```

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
