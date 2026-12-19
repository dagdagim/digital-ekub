# Admin portal (Next.js standalone server with the BFF route handlers).
# Build from the repository root:  docker build -f apps/admin/Dockerfile -t digital-ekub-admin .
# Run one replica (or sticky sessions): the BFF's single-flight token refresh is per process (ADR 0005).

FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY apps/admin/package.json apps/admin/
COPY packages/web-kit/package.json packages/web-kit/
RUN pnpm install --frozen-lockfile --filter @digital-ekub/admin...
COPY packages/web-kit packages/web-kit
COPY apps/admin apps/admin
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @digital-ekub/admin build

FROM node:24-alpine AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3100 HOSTNAME=0.0.0.0
WORKDIR /app
# apk upgrade: base-image packages with published fixes. npm and corepack are removed: the app
# never runs them, and the bundled npm carries its own vulnerable dependencies (e.g. tar).
RUN apk upgrade --no-cache && apk add --no-cache tini \
 && addgroup -S -g 10001 app && adduser -S -u 10001 -G app app \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
COPY --from=build --chown=app:app /repo/apps/admin/.next/standalone ./
COPY --from=build --chown=app:app /repo/apps/admin/.next/static ./apps/admin/.next/static
USER 10001:10001
EXPOSE 3100
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "apps/admin/server.js"]
# Configuration is environment only (see .env.example): API_URL points at the internal API with
# ADMIN_ROUTES_ENABLED=true. Serve it behind TLS on an internal hostname; cookies are __Host- + Secure.
