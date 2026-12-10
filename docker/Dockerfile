# Production image (phase 16 will add Caddy, backups and hardening).
FROM node:24-alpine AS build
RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile \
  && pnpm --filter @calepin/shared build \
  && pnpm --filter web exec vite build \
  && pnpm --filter server build

FROM node:24-alpine
RUN corepack enable
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3333 ATTACHMENTS_DIR=/data/attachments
# Attachment files: keep them on a volume, and back them up with the database.
VOLUME /data/attachments
COPY --from=build /app/server/build ./
COPY --from=build /app/shared ./node_modules/@calepin/shared
RUN pnpm install --prod --ignore-scripts
EXPOSE 3333
CMD ["node", "bin/server.js"]
