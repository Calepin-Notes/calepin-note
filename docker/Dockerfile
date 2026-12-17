# Production image of the server and the web app (SPEC §11.16).
# Build from the repository root:
#   docker build -f docker/Dockerfile -t calepin-notes .
# Behind a proxy that re-signs TLS, pass its CA as an optional build secret:
#   docker build --secret id=build_ca,src=/path/ca.crt ...

FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /app

# Every dependency of the workspace, for the builds. Fetched from the lock
# file alone, so a change of the sources keeps this layer cached.
FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=secret,id=build_ca,required=false \
  if [ -s /run/secrets/build_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; fi \
  && pnpm fetch
COPY . .
RUN NODE_ENV=development pnpm install --offline --frozen-lockfile
RUN pnpm --filter @calepin/shared build \
  && pnpm --filter web exec vite build \
  && pnpm --filter server build
# Production dependencies of the server only. The shared package is
# deployed from its sources (scripts skipped): its built files are added.
RUN --mount=type=secret,id=build_ca,required=false \
  if [ -s /run/secrets/build_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; fi \
  && pnpm --filter server --prod --ignore-scripts deploy /deploy \
  && cp -r shared/dist "$(readlink -f /deploy/node_modules/@calepin/shared)/"

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
  HOST=0.0.0.0 \
  PORT=3333 \
  TZ=UTC \
  LOG_LEVEL=info \
  ATTACHMENTS_DIR=/data/attachments
COPY --from=build --chown=node:node /app/server/build ./
COPY --from=build --chown=node:node /deploy/node_modules ./node_modules
# Attachment files: a volume, backed up with the database.
RUN mkdir -p /data/attachments && chown node:node /data/attachments
VOLUME /data/attachments
USER node
EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Node.js is not meant to run as PID 1: the compose files run the
# container with `init: true` (docker run --init).
CMD ["node", "bin/server.js"]
