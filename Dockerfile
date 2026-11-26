# syntax=docker/dockerfile:1
# Small multi-arch image (amd64, arm64): build with Node 24 and dev deps,
# run on plain Alpine with its Node 22 runtime (no npm) and only runtime deps.

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Serve under a sub-path, such as /tesla. Baked in at build time.
ARG BASE_PATH=""
ENV BASE_PATH=${BASE_PATH}
RUN npm run build && npm prune --omit=dev

FROM alpine:3.22
RUN apk add --no-cache nodejs icu-data-full tzdata tini && addgroup -S app && adduser -S -G app app
WORKDIR /app
ARG BASE_PATH=""
ARG VERSION="dev"
ENV NODE_ENV=production PORT=3000 BASE_PATH=${BASE_PATH}
LABEL org.opencontainers.image.title="teslamate-dash" \
      org.opencontainers.image.description="Read-only, phone-friendly dashboard for TeslaMate" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.version="${VERSION}"
COPY --from=build --chown=app:app /app/build ./build
COPY --from=build --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/package.json ./
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}${BASE_PATH}/healthz" >/dev/null || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "build"]
