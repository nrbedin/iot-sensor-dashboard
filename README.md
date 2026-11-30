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
| 2     | Simulador: dispositivos fictícios publicando no MQTT                       | ⏳     |
| 3     | API Fastify em camadas: health check, logs estruturados e Swagger/OpenAPI  | ⏳     |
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
packages/shared   tipos e regras do domínio (sensores, leituras, limites)
apps/             worker (simulador), api e dashboard, nas próximas etapas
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
