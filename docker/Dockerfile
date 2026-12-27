# Production image of the server and the web app (SPEC §11.16).
# Build from the repository root:
#   docker build -f docker/Dockerfile -t calepin-notes .
# Behind a proxy that re-signs TLS, pass its CA bundle as an optional build
# secret (used by pnpm and apk), and the proxy as a build argument:
#   docker build --secret id=build_ca,src=/path/ca.crt --build-arg https_proxy=http://proxy:port ...

FROM node:24.24-alpine AS base
RUN corepack enable
WORKDIR /app

# Every dependency of the workspace, for the builds. Fetched from the lock
# file alone, so a change of the sources keeps this layer cached.
FROM base AS build
COPY --chmod=755 docker/with-build-ca.sh /usr/local/bin/with-build-ca
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=secret,id=build_ca,required=false with-build-ca pnpm fetch
COPY . .
RUN NODE_ENV=development pnpm install --offline --frozen-lockfile
# Version of the release (X.Y.Z), which the web app announces after an update
# ("What's new"). Empty for a build that is not a release: nothing is announced.
ARG APP_VERSION=
RUN pnpm --filter @calepin/shared build \
  && APP_VERSION="$APP_VERSION" pnpm --filter web exec vite build \
  && pnpm --filter server build \
  && pnpm --filter site build
# Production dependencies of the server only. The shared package is
# deployed from its sources (scripts skipped): its built files are added.
RUN --mount=type=secret,id=build_ca,required=false \
  with-build-ca pnpm --filter server --prod --ignore-scripts deploy /deploy \
  && cp -r shared/dist "$(readlink -f /deploy/node_modules/@calepin/shared)/"

FROM node:24.24-alpine AS runtime
WORKDIR /app
# Backups (node ace backup:*): the PostgreSQL client of the server's major
# version (docker-compose.prod.yml runs postgres:18) and rclone for the
# off-site copy.
# with-build-ca is mounted from the build stage, never copied into the image.
RUN --mount=type=secret,id=build_ca,required=false \
  --mount=type=bind,from=build,source=/usr/local/bin/with-build-ca,target=/usr/local/bin/with-build-ca \
  with-build-ca apk add --no-cache postgresql18-client rclone
ENV NODE_ENV=production \
  HOST=0.0.0.0 \
  PORT=3333 \
  TZ=UTC \
  LOG_LEVEL=info \
  ATTACHMENTS_DIR=/data/attachments \
  BACKUP_DIR=/backups
COPY --from=build --chown=node:node /app/server/build ./
COPY --from=build --chown=node:node /deploy/node_modules ./node_modules
# Static marketing site (site/), copied into Caddy's volume by the `site`
# service of docker-compose.prod.yml.
COPY --from=build --chown=node:node /app/site/dist ./site
COPY --chmod=755 docker/publish-site.sh /usr/local/bin/publish-site
# Attachment files: mount a volume here (docker-compose.prod.yml does), and
# back it up with the database.
RUN mkdir -p /data/attachments /backups /srv/site && chown node:node /data/attachments /backups /srv/site
USER node
EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Node.js is not meant to run as PID 1: the compose files run the
# container with `init: true` (docker run --init).
CMD ["node", "bin/server.js"]
