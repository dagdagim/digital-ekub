# Customer and organizer web app (Next.js standalone server with the BFF route handlers).
# Build from the repository root:  docker build -f apps/web/Dockerfile -t digital-ekub-web .
# Run one replica (or sticky sessions): the BFF's single-flight token refresh is per process (ADR 0005).

FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY apps/web/package.json apps/web/
COPY packages/web-kit/package.json packages/web-kit/
RUN pnpm install --frozen-lockfile --filter @digital-ekub/web...
COPY packages/web-kit packages/web-kit
COPY apps/web apps/web
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @digital-ekub/web build

FROM node:24-alpine AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3200 HOSTNAME=0.0.0.0
WORKDIR /app
# apk upgrade: base-image packages with published fixes. npm and corepack are removed: the app
# never runs them, and the bundled npm carries its own vulnerable dependencies (e.g. tar).
RUN apk upgrade --no-cache && apk add --no-cache tini \
 && addgroup -S -g 10001 app && adduser -S -u 10001 -G app app \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
COPY --from=build --chown=app:app /repo/apps/web/.next/standalone ./
COPY --from=build --chown=app:app /repo/apps/web/.next/static ./apps/web/.next/static
USER 10001:10001
EXPOSE 3200
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "apps/web/server.js"]
# Configuration is environment only (see .env.example): API_URL points at the API (customer routes;
# the BFF never forwards /admin, /dev, /health or webhook paths). Serve it behind TLS; cookies are __Host- + Secure.
