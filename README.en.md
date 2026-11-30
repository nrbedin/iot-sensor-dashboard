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
| 4    | MQTT ingestion and PostgreSQL persistence with Prisma                   | ⏳     |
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
apps/api          Fastify API (REST, OpenAPI, health check)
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
├── schemas.ts           shared schemas (ErrorResponse, SensorKind)
├── plugins/             error handling and Swagger
└── modules/
    ├── health/          routes, schemas and HealthService (injectable checks)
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

| Variable    | Default   | Description      |
| ----------- | --------- | ---------------- |
| `HOST`      | `0.0.0.0` | listen interface |
| `PORT`      | `3000`    | HTTP port        |
| `LOG_LEVEL` | `info`    | log level        |

```bash
npm run dev -w @iot/api   # http://localhost:3000/docs
```

## Running locally

Requires Node 24 (see `.nvmrc`).

```bash
npm install
npm run check   # formatting, lint, types and tests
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
