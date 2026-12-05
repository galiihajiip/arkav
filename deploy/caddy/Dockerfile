# syntax=docker/dockerfile:1.7
# Builds the PWA and serves it with Caddy, which also proxies /api, /health and /ready to the API over HTTPS.
FROM node:22-alpine AS web
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/vision/package.json packages/vision/
COPY packages/api-client/package.json packages/api-client/
COPY packages/ui-tokens/package.json packages/ui-tokens/
COPY packages/i18n/package.json packages/i18n/
COPY packages/speech/package.json packages/speech/
COPY packages/cognition/package.json packages/cognition/
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile --filter @regain/web...
COPY packages/vision packages/vision
COPY packages/api-client packages/api-client
COPY packages/ui-tokens packages/ui-tokens
COPY packages/i18n packages/i18n
COPY packages/speech packages/speech
COPY packages/cognition packages/cognition
COPY apps/web apps/web
# prepare-assets downloads the official MediaPipe models and Whisper (pinned, SHA-256 verified) during the build.
ARG REGAIN_BUILD=docker
ENV REGAIN_BUILD=$REGAIN_BUILD
RUN pnpm --filter @regain/web build

FROM caddy:2-alpine
COPY deploy/caddy/Caddyfile /etc/caddy/Caddyfile
COPY --from=web /repo/apps/web/dist /srv
