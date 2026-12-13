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

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN apk add --no-cache tini && addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /out ./
USER app
EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
# Secrets are mounted at /run/secrets (SECRETS_DIR); never baked into the image.
# Migrations run as a separate release job: node node_modules/prisma/build/index.js migrate deploy
# (prisma CLI is a dev dependency; the release job uses the build stage image).
