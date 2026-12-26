# syntax=docker/dockerfile:1
# Trois images : --target api, worker ou web.

FROM node:22.14.0-slim AS base
# OpenSSL : exigé par le moteur de migration de Prisma.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /repo

FROM base AS manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/

FROM manifests AS sources
RUN pnpm install --frozen-lockfile
COPY . .

FROM sources AS api-build
RUN pnpm exec turbo run build --filter=@shift/api

FROM sources AS web-build
ENV NEXT_STANDALONE=true NEXT_TELEMETRY_DISABLED=1
RUN pnpm exec turbo run build --filter=@shift/web

FROM manifests AS api-dependencies
RUN pnpm install --frozen-lockfile --prod --filter "@shift/api..."

FROM base AS api
ENV NODE_ENV=production API_HOST=0.0.0.0 PDF_DIR=/data/pdf
RUN install -d -o node -g node /data/pdf
COPY --from=api-dependencies /repo ./
COPY --from=api-build /repo/packages/shared/dist packages/shared/dist
COPY --from=api-build /repo/apps/api/dist apps/api/dist
COPY apps/api/assets apps/api/assets
COPY apps/api/prisma apps/api/prisma
COPY apps/api/prisma.config.ts apps/api/
WORKDIR /repo/apps/api
USER node
EXPOSE 3101
CMD ["node", "dist/main.js"]

# Même code que l'API, plus Chromium à la version exacte de Playwright (ADR-004).
FROM api AS worker
USER root
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN node node_modules/playwright/cli.js install --with-deps --only-shell chromium
USER node
CMD ["node", "dist/worker.js"]

FROM node:22.14.0-slim AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3100
WORKDIR /repo
COPY --from=web-build /repo/apps/web/.next/standalone ./
COPY --from=web-build /repo/apps/web/.next/static apps/web/.next/static
COPY apps/web/public apps/web/public
USER node
EXPOSE 3100
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + '/login').then((r) => process.exit(r.ok ? 0 : 1))"
CMD ["node", "apps/web/server.js"]
