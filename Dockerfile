# syntax=docker/dockerfile:1
# Kinly: Vue frontend built with Vite, served by the Bun server.
ARG BUN_VERSION=1.4.5

# Kinly runs no native packages, so these stages build once for every platform.
FROM --platform=$BUILDPLATFORM oven/bun:${BUN_VERSION} AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM --platform=$BUILDPLATFORM oven/bun:${BUN_VERSION} AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

FROM oven/bun:${BUN_VERSION}-slim
WORKDIR /app
ENV NODE_ENV=production \
    KINLY_HOST=0.0.0.0 \
    PORT=3000 \
    KINLY_DATA_DIR=/data
# /data is created here so a fresh named volume inherits the bun user.
RUN mkdir -p /data /backups && chown bun:bun /data /backups && chmod 0700 /data /backups
COPY --from=deps --chown=root:root /app/node_modules ./node_modules
COPY --from=build --chown=root:root /app/dist ./dist
COPY --chown=root:root package.json bun.lock ./
COPY --chown=root:root server ./server
COPY --chown=root:root deploy/backup.ts ./deploy/backup.ts
USER bun
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["bun", "-e", "fetch('http://127.0.0.1:3000/healthz').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
STOPSIGNAL SIGTERM
CMD ["bun", "server/index.ts"]
