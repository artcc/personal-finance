# syntax=docker/dockerfile:1
FROM node:26.15.1-bookworm-slim AS development
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && npm install --global pnpm@12.30.1
WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/api-client/package.json packages/api-client/package.json
RUN pnpm install --frozen-lockfile
COPY . .

FROM development AS builder
RUN pnpm build:api

FROM builder AS api-package
RUN pnpm --filter @personal-finance/api deploy --prod /out/api

FROM builder AS web-build
RUN pnpm api:generate \
    && pnpm --filter @personal-finance/api-client build \
    && pnpm --filter @personal-finance/web build

FROM node:26.15.1-bookworm-slim AS api
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=api-package --chown=node:node /out/api ./
COPY --chmod=755 infra/docker/database-env.sh /usr/local/bin/database-env
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/v1/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["database-env"]
CMD ["sh", "-ec", "node node_modules/prisma/build/index.js migrate deploy && exec node dist/main.js"]

FROM nginxinc/nginx-unprivileged:1.30.4-alpine AS web
COPY infra/docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=web-build /workspace/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
