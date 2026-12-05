# iot-sensor-dashboard

🇧🇷 Português · 🇺🇸 [English](README.en.md)

[![CI](https://github.com/nrbedin/iot-sensor-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/nrbedin/iot-sensor-dashboard/actions/workflows/ci.yml)

Sensores IoT simulados publicando leituras via **MQTT**, uma **API Fastify** que
grava e expõe esses dados (REST, WebSocket e Swagger/OpenAPI) e um **dashboard
React** com gráficos, histórico e alertas por limite. Tudo sobe com um comando:
`npm run dev:all` (sem Docker) ou `docker compose up`.

> Projeto de portfólio. O cenário (uma estufa e uma sala de servidores) e todos
> os dados são fictícios e gerados pelo simulador.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/dashboard-dark.png" />
  <img alt="Dashboard com os valores ao vivo, o gráfico de temperatura com os limites e a lista de alertas" src="docs/dashboard.png" />
</picture>

## Destaques

- **Ingestão idempotente**: mensagens MQTT reentregues não duplicam leituras
  (índice único + `skipDuplicates`), e leituras fora de ordem não voltam o
  "visto por último" no tempo.
- **Alertas por período**, não por leitura: uma regra pura decide abrir, fechar
  ou trocar de lado, e um índice único parcial impede dois alertas abertos para
  o mesmo sensor.
- **Um schema para tudo** na API: o TypeBox valida, serializa, gera os tipos e
  a documentação OpenAPI.
- **Testes com banco de verdade**: um PostgreSQL por arquivo de teste, em
  paralelo, rodando num fuso não UTC para pegar bugs de horário (um deles foi
  achado e corrigido assim).
- **Roda em qualquer lugar**: sem Docker no dia a dia, com Docker para quem
  preferir, e o CI sobe o compose inteiro e testa o sistema funcionando.

## Status

Versão **0.1.0**: etapas 1 a 7 prontas, construídas uma por PR. As opcionais
ficam para as próximas versões. Veja o [CHANGELOG](CHANGELOG.md).

| Etapa | Conteúdo                                                                   | Status |
| ----- | -------------------------------------------------------------------------- | ------ |
| 1     | Monorepo, TypeScript, ESLint, Prettier, Vitest, CI e domínio compartilhado | ✅     |
| 2     | Simulador: dispositivos fictícios publicando no MQTT                       | ✅     |
| 3     | API Fastify em camadas: health check, logs estruturados e Swagger/OpenAPI  | ✅     |
| 4     | Ingestão MQTT e persistência no PostgreSQL com Prisma                      | ✅     |
| 5     | REST de leituras e alertas, WebSocket em tempo real                        | ✅     |
| 6     | Dashboard React: gráficos, histórico e alertas                             | ✅     |
| 7     | Tudo num comando: `npm run dev:all` e `docker compose up` testado no CI    | ✅     |
| 8     | Opcional: logs no OpenObserve                                              | 🔜     |
| 9     | Opcional: app Flutter consumindo a mesma API                               | 🔜     |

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
apps/api          API Fastify (ingestão MQTT, PostgreSQL, REST, OpenAPI)
scripts/          dev:all, PostgreSQL e broker locais, smoke test
docker/           nginx e Mosquitto do compose
test/             setup dos testes com banco
apps/dashboard    dashboard React (Vite, TanStack Query, Recharts)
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
├── container.ts         cria repositórios e serviços uma vez só
├── events.ts            EventBus: ingestão e alertas → clientes WebSocket
├── config.ts            variáveis de ambiente validadas
├── infra/               Prisma (PostgreSQL), health checks do banco e do MQTT
├── schemas.ts           schemas compartilhados (ErrorResponse, SensorKind)
├── plugins/             tratamento de erros e Swagger
└── modules/
    ├── alerts/          regra de alerta (função pura), AlertService, limites
    ├── devices/         dispositivos com o último valor de cada sensor
    ├── health/          rotas, schemas e HealthService (checagens injetáveis)
    ├── ingestion/       ReadingIngestor: assina o MQTT, valida e grava em lotes
    ├── readings/        repositório, consultas e série agregada
    ├── sensors/         catálogo de tipos de sensor
    └── stream/          WebSocket em tempo real
```

| Método | Rota                    | Descrição                                                        |
| ------ | ----------------------- | ---------------------------------------------------------------- |
| GET    | `/health/live`          | o processo está de pé (não consulta dependências)                |
| GET    | `/health/ready`         | checa as dependências; `503` se alguma falhar                    |
| GET    | `/v1/sensor-kinds`      | tipos de sensor e unidades                                       |
| GET    | `/v1/devices`           | dispositivos e o último valor de cada sensor                     |
| GET    | `/v1/readings`          | leituras, com filtros `deviceId`, `kind`, `from`, `to`, `limit`  |
| GET    | `/v1/readings/series`   | média, mínimo, máximo e contagem por intervalo (`bucketSeconds`) |
| GET    | `/v1/alerts`            | alertas, mais novos primeiro; `active=true` só os abertos        |
| GET    | `/v1/thresholds`        | limites por tipo de sensor                                       |
| PUT    | `/v1/thresholds/{kind}` | muda um limite (`{ "min": 10, "max": 28 }`, `null` = sem limite) |
| WS     | `/v1/stream`            | eventos em tempo real (veja abaixo)                              |
| GET    | `/docs`                 | Swagger UI (o documento OpenAPI fica em `/docs/json`)            |

- **Logs**: JSON estruturado (pino), com `reqId` em cada linha; o
  `x-request-id` do cliente é reaproveitado e sempre devolvido na resposta.
- **Erros**: todos no formato `{ statusCode, error, message }`; erros 5xx são
  registrados no log e respondem uma mensagem genérica.

| Variável       | Padrão                                     | Descrição           |
| -------------- | ------------------------------------------ | ------------------- |
| `HOST`         | `0.0.0.0`                                  | interface de escuta |
| `PORT`         | `3000`                                     | porta HTTP          |
| `LOG_LEVEL`    | `info`                                     | nível dos logs      |
| `DATABASE_URL` | `postgresql://iot:iot@localhost:54329/iot` | PostgreSQL          |
| `MQTT_URL`     | `mqtt://localhost:1883`                    | broker MQTT         |

```bash
npm run dev -w @iot/api   # http://localhost:3000/docs
```

## Ingestão e banco de dados

O `ReadingIngestor` assina `sensors/+/+` com QoS 1, valida cada mensagem (JSON,
campos e tópico coerente com o conteúdo) e grava em lotes (a cada 500 ms ou 100
leituras). Mensagens inválidas são descartadas com um aviso no log.

- **Idempotente**: um índice único em `(device_id, kind, measured_at)` faz uma
  mensagem reentregue pelo MQTT ser ignorada, sem duplicar a leitura.
- **Dispositivos**: criados na primeira leitura; `last_seen_at` nunca volta no
  tempo, mesmo com mensagens fora de ordem.
- **Fuso horário**: a sessão do banco é fixada em UTC, e os testes rodam num
  banco em `America/Sao_Paulo` para garantir que o horário gravado é o certo.
- **Resiliente**: a API sobe mesmo com o broker fora; o `/health/ready`
  responde `503` até ele voltar.

### Alertas e tempo real

Cada leitura nova passa pelos limites do seu tipo de sensor. Fora da faixa, abre
um alerta; de volta à faixa, o alerta é fechado. Enquanto o sensor continua fora,
nada se repete: é **um alerta por período**, não um por leitura.

| Sensor        | Padrão     | Observação                     |
| ------------- | ---------- | ------------------------------ |
| `temperature` | 10 a 30 °C |                                |
| `humidity`    | 30 a 80 %  |                                |
| `door`        | máximo `0` | porta aberta (`1`) gera alerta |

- A decisão (abrir, fechar, trocar de lado ou nada) é uma função pura,
  `decideAlert`, testada caso a caso.
- O `AlertService` guarda em memória os limites e os alertas abertos; só vai ao
  banco quando um alerta abre ou fecha. Leituras atrasadas são ignoradas.
- Um índice único parcial (`WHERE ended_at IS NULL`) garante no banco que um
  sensor nunca tem dois alertas abertos.

O WebSocket em `/v1/stream` envia, em JSON:

```json
{ "type": "reading", "data": { "deviceId": "greenhouse-01", "kind": "temperature", "value": 31.1, "measuredAt": "..." } }
{ "type": "alert.opened", "data": { "id": "3", "level": "above", "limit": 30, "value": 31.1, "endedAt": null, "...": "..." } }
{ "type": "alert.closed", "data": { "id": "3", "endedAt": "...", "...": "..." } }
```

Os tipos dessas respostas (`DeviceSummary`, `AlertDto`, `StreamEvent`...) ficam
no `@iot/shared`, para o dashboard usar os mesmos.

### PostgreSQL local, sem instalar nada

```bash
npm run db            # sobe o PostgreSQL 17 e aplica as migrações; Ctrl+C desliga
npm run db -- reset   # apaga os dados locais e começa do zero
```

Usa o pacote [`embedded-postgres`](https://github.com/leinelissen/embedded-postgres)
(binários oficiais do PostgreSQL). Os dados ficam em `.data/postgres`, fora do
git. Conexão: `postgresql://iot:iot@localhost:54329/iot` (dá para abrir no
DBeaver).

Migrações com Prisma: `npm run migrate:dev -w @iot/api` cria uma nova a partir
do `schema.prisma`.

### Testes com banco

`npm test` sobe sozinho um PostgreSQL temporário, aplica as migrações num banco
modelo e cria um banco por arquivo de teste, para rodarem em paralelo sem
interferir um no outro. No CI, o PostgreSQL é um serviço do GitHub Actions
(`TEST_DATABASE_URL`).

## Dashboard

React 19 + Vite. Os dados vêm da API pela mesma origem (`/v1/...`): o Vite faz
o proxy em desenvolvimento, inclusive do WebSocket, então não precisa de CORS.

- **Ao vivo**: o hook `useStream` assina o `/v1/stream` e aplica cada evento no
  cache do TanStack Query; cartões e alertas mudam sem recarregar. Se a conexão
  cai, reconecta com espera crescente (1 s, 2 s, 4 s... até 10 s) e mostra o
  estado no topo.
- **Gráfico**: média por intervalo com a faixa de mínimo e máximo e as linhas de
  limite, em 15 min, 1 h, 6 h ou 24 h (série agregada da API). Tem tooltip e
  uma visão em tabela com os mesmos dados.
- **Alertas**: abertos e encerrados recentemente, sempre com ícone e texto, não
  só cor.
- **Limites**: editáveis na própria tela (`PUT /v1/thresholds/{kind}`); erros da
  API aparecem como vieram.
- Tema claro e escuro: segue o sistema por padrão, e o seletor **Sistema / Claro / Escuro**
  no cabeçalho força um deles (a escolha fica salva no navegador). Layout que cabe no celular.
- Os tipos das respostas vêm do `@iot/shared`, os mesmos que a API usa.

## Rodando localmente

Requer Node 24 (veja `.nvmrc`). Não precisa de Docker nem de PostgreSQL instalado.

```bash
npm install
npm run check   # formatação, lint, tipos e testes
```

Para subir o sistema inteiro num terminal só (banco, broker, API, simulador e
dashboard), sem Docker:

```bash
npm run dev:all   # dashboard em http://localhost:5173 · API em http://localhost:3000/docs
```

Para ver um alerta de porta na hora, com o sistema rodando, em outro terminal:

```bash
npm run door -- greenhouse-01 open     # porta presa aberta: o alerta abre
npm run door -- greenhouse-01 closed   # porta presa fechada: o alerta fecha
npm run door -- greenhouse-01 auto     # volta a abrir e fechar ao acaso
```

O mesmo vale para `server-room-01`. O comando publica no tópico
`simulator/{deviceId}/door`, que o simulador escuta.

Ctrl+C desliga tudo. Cada parte também sobe sozinha: `npm run db`,
`npm run broker`, `npm run dev -w @iot/api`, `npm run dev -w @iot/worker` e
`npm run dev -w @iot/dashboard`.

### Com Docker

```bash
docker compose up --build   # dashboard em http://localhost:8080 · API em http://localhost:3000/docs
```

Sobe PostgreSQL 17, Mosquitto, as migrações (um job que roda e termina), a API,
o simulador e o dashboard num nginx que também faz o proxy da API e do
WebSocket. Um único `Dockerfile` tem um alvo por serviço; as imagens de execução
levam só as dependências de produção e rodam sem root.

O CI sobe esse mesmo compose a cada PR e roda `scripts/smoke.mjs`, que confere
o dashboard, o health check, as leituras chegando dos dois dispositivos, o
OpenAPI e o WebSocket. O script funciona contra qualquer instância:
`node scripts/smoke.mjs http://localhost:5173`.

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
