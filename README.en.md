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
| 2    | Simulator: fictional devices publishing to MQTT                         | ⏳     |
| 3    | Layered Fastify API: health check, structured logs and Swagger/OpenAPI  | ⏳     |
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
packages/shared   domain types and rules (sensors, readings, thresholds)
apps/             worker (simulator), api and dashboard, in the next steps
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
