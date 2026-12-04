# syntax=docker/dockerfile:1.7
# Builds the PWA and serves it with Caddy, which also proxies /api, /health and /ready to the API over HTTPS.
FROM node:22-alpine AS web
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/web/package.json apps/web/
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile --filter @regain/web...
COPY apps/web apps/web
RUN pnpm --filter @regain/web build

FROM caddy:2-alpine
COPY deploy/caddy/Caddyfile /etc/caddy/Caddyfile
COPY --from=web /repo/apps/web/dist /srv
