# iot-sensor-dashboard

🇧🇷 Português · 🇺🇸 [English](README.en.md)

[![CI](https://github.com/nrbedin/iot-sensor-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/nrbedin/iot-sensor-dashboard/actions/workflows/ci.yml)

Sensores IoT simulados publicando leituras via **MQTT**, uma **API Fastify** que
grava e expõe esses dados (REST, WebSocket e Swagger/OpenAPI) e um **dashboard
React** com gráficos, histórico e alertas por limite. Tudo sobe com
`docker compose up`.

> Projeto de portfólio. O cenário (uma estufa e uma sala de servidores) e todos
> os dados são fictícios e gerados pelo simulador.

## Status

Em construção, uma etapa por PR.

| Etapa | Conteúdo                                                                   | Status |
| ----- | -------------------------------------------------------------------------- | ------ |
| 1     | Monorepo, TypeScript, ESLint, Prettier, Vitest, CI e domínio compartilhado | ✅     |
| 2     | Simulador: dispositivos fictícios publicando no MQTT                       | ✅     |
| 3     | API Fastify em camadas: health check, logs estruturados e Swagger/OpenAPI  | ✅     |
| 4     | Ingestão MQTT e persistência no PostgreSQL com Prisma                      | ⏳     |
| 5     | REST de leituras e alertas, WebSocket em tempo real                        | ⏳     |
| 6     | Dashboard React: gráficos, histórico e alertas                             | ⏳     |
| 7     | `docker compose up` com broker, banco, API, simulador e dashboard          | ⏳     |
| 8     | Opcional: logs no OpenObserve                                              | ⏳     |
| 9     | Opcional: app Flutter consumindo a mesma API                               | ⏳     |

## Arquitetura

```text
 simulador ──MQTT──▶ Mosquitto ──MQTT──▶ API Fastify ──▶ PostgreSQL
                                           │
                               REST · WebSocket · OpenAPI
                                           │
                                           ▼
                                    dashboard React
```

## Estrutura

```text
packages/shared   tipos e regras do domínio (sensores, leituras, tópicos, limites)
apps/worker       simulador que publica as leituras no MQTT
apps/api          API Fastify (REST, OpenAPI, health check)
apps/             dashboard, nas próximas etapas
```

## Contrato MQTT

Cada leitura é publicada com QoS 1 no tópico `sensors/{deviceId}/{kind}`, com
um JSON validado por `parseReading` do `@iot/shared`:

```json
{
  "deviceId": "greenhouse-01",
  "kind": "temperature",
  "value": 24.3,
  "measuredAt": "2026-01-01T12:00:00.000Z"
}
```

`kind` é `temperature` (°C), `humidity` (%) ou `door` (`1` aberta, `0`
fechada).

## Simulador

O worker simula dois dispositivos fictícios, `greenhouse-01` (estufa) e
`server-room-01` (sala de servidores). Temperatura e umidade oscilam em torno de
um valor normal, com picos raros para disparar alertas; a porta abre e fecha ao
acaso. Com a mesma semente, a sequência de leituras é sempre a mesma.

| Variável              | Padrão                  | Descrição                         |
| --------------------- | ----------------------- | --------------------------------- |
| `MQTT_URL`            | `mqtt://localhost:1883` | endereço do broker                |
| `PUBLISH_INTERVAL_MS` | `2000`                  | intervalo entre leituras (≥ 100)  |
| `SIM_SEED`            | aleatória               | semente para repetir uma execução |
| `LOG_LEVEL`           | `info`                  | nível dos logs JSON (pino)        |

```bash
npm run dev -w @iot/worker   # precisa de um broker MQTT rodando
```

## API

Fastify com TypeBox: o mesmo schema valida a entrada, serializa a saída, gera
os tipos TypeScript e a documentação OpenAPI 3.1.

```text
apps/api/src
├── server.ts            sobe o servidor e trata SIGINT/SIGTERM
├── app.ts               buildApp(): monta o app sem abrir porta (testes usam inject)
├── config.ts            variáveis de ambiente validadas
├── schemas.ts           schemas compartilhados (ErrorResponse, SensorKind)
├── plugins/             tratamento de erros e Swagger
└── modules/
    ├── health/          rotas, schemas e HealthService (checagens injetáveis)
    └── sensors/         catálogo de tipos de sensor
```

| Método | Rota               | Descrição                                             |
| ------ | ------------------ | ----------------------------------------------------- |
| GET    | `/health/live`     | o processo está de pé (não consulta dependências)     |
| GET    | `/health/ready`    | checa as dependências; `503` se alguma falhar         |
| GET    | `/v1/sensor-kinds` | tipos de sensor e unidades                            |
| GET    | `/docs`            | Swagger UI (o documento OpenAPI fica em `/docs/json`) |

- **Logs**: JSON estruturado (pino), com `reqId` em cada linha; o
  `x-request-id` do cliente é reaproveitado e sempre devolvido na resposta.
- **Erros**: todos no formato `{ statusCode, error, message }`; erros 5xx são
  registrados no log e respondem uma mensagem genérica.

| Variável    | Padrão    | Descrição           |
| ----------- | --------- | ------------------- |
| `HOST`      | `0.0.0.0` | interface de escuta |
| `PORT`      | `3000`    | porta HTTP          |
| `LOG_LEVEL` | `info`    | nível dos logs      |

```bash
npm run dev -w @iot/api   # http://localhost:3000/docs
```

## Rodando localmente

Requer Node 24 (veja `.nvmrc`).

```bash
npm install
npm run check   # formatação, lint, tipos e testes
```

| Script              | O que faz                    |
| ------------------- | ---------------------------- |
| `npm test`          | testes com Vitest            |
| `npm run lint`      | ESLint                       |
| `npm run typecheck` | `tsc -b` em todos os pacotes |
| `npm run format`    | formata com Prettier         |
| `npm run check`     | tudo acima, como no CI       |

## Licença

[MIT](LICENSE)

## Autora

**Naiara Bedin**: desenvolvedora de software.

- Portfólio: [nrbedin.github.io](https://nrbedin.github.io)
- LinkedIn: [linkedin.com/in/naiara-bedin](https://www.linkedin.com/in/naiara-bedin)
- GitHub: [@nrbedin](https://github.com/nrbedin)
