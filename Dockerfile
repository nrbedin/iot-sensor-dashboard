# One Dockerfile, one target per service:
#   docker build --target api | worker | migrate | dashboard .
# docker-compose.yml builds each target.

# ---- dependencies (cached while package files do not change) ----
FROM node:24-slim AS deps
WORKDIR /app
# The Prisma CLI (generate, migrate) needs OpenSSL; the runtime images do not.
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY apps/dashboard/package.json apps/dashboard/
# The root postinstall generates the Prisma client, which needs the schema.
COPY apps/api/prisma apps/api/prisma
COPY apps/api/prisma.config.ts apps/api/
RUN npm ci --no-audit --no-fund

# ---- build every workspace ----
FROM deps AS build
COPY . .
RUN npm run build

# ---- one-shot job: apply database migrations, then exit ----
FROM build AS migrate
WORKDIR /app/apps/api
ENV PRISMA_HIDE_UPDATE_MESSAGE=1
CMD ["npx", "prisma", "migrate", "deploy"]

# ---- production dependencies only, shared by api and worker ----
FROM node:24-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY apps/dashboard/package.json apps/dashboard/
# No install scripts: the Prisma client is already compiled into apps/api/dist.
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund -w @iot/api -w @iot/worker -w @iot/shared
COPY --from=build /app/packages/shared/dist packages/shared/dist

FROM runtime AS api
COPY --from=build /app/apps/api/dist apps/api/dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=6 \
  CMD ["node", "-e", "fetch('http://localhost:3000/health/ready').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "apps/api/dist/server.js"]

FROM runtime AS worker
COPY --from=build /app/apps/worker/dist apps/worker/dist
USER node
CMD ["node", "apps/worker/dist/main.js"]

# ---- static dashboard behind nginx, which also proxies the API ----
FROM nginxinc/nginx-unprivileged:stable-alpine AS dashboard
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/dashboard/dist /usr/share/nginx/html
EXPOSE 8080
