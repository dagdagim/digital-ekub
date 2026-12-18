# One image for both processes: `node dist/main.js` (api) and `node dist/worker.js` (worker).
# Build from the repository root:  docker build -f apps/api/Dockerfile -t digital-ekub-api .

FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @digital-ekub/api...
COPY apps/api apps/api
RUN pnpm --filter @digital-ekub/api exec prisma generate \
 && pnpm --filter @digital-ekub/api build \
 && pnpm deploy --legacy --filter @digital-ekub/api --prod /out \
 && cp -r apps/api/dist apps/api/prisma /out/ \
 && cd /out && /repo/apps/api/node_modules/.bin/prisma generate --schema prisma/schema.prisma

# Migration image (--target migrate): only the Prisma CLI and the migrations. Runs as a Job before
# each release (infra/helm); the runtime image below carries no schema tooling.
FROM node:24-alpine AS migrate
ARG PRISMA_VERSION=6.19.3
WORKDIR /app
RUN apk add --no-cache tini openssl && addgroup -S -g 10001 app && adduser -S -u 10001 -G app app \
 && npm install --no-save --no-audit --no-fund prisma@${PRISMA_VERSION} && npm cache clean --force
COPY --chown=app:app apps/api/prisma/schema.prisma ./prisma/schema.prisma
COPY --chown=app:app apps/api/prisma/migrations ./prisma/migrations
USER 10001:10001
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node_modules/.bin/prisma", "migrate", "deploy", "--schema", "prisma/schema.prisma"]

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN apk add --no-cache tini && addgroup -S -g 10001 app && adduser -S -u 10001 -G app app
COPY --from=build --chown=app:app /out ./
USER 10001:10001
EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
# Secrets are mounted at /run/secrets (SECRETS_DIR); never baked into the image.
# Migrations run as a separate release job: node node_modules/prisma/build/index.js migrate deploy
# (prisma CLI is a dev dependency; the release job uses the build stage image).
