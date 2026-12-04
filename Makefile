SHELL := /bin/bash
COMPOSE := docker compose

.PHONY: up down logs ps test test-api test-web lint e2e bench reset certs lan-ip

up:            ## Build and start the full stack, wait until healthy
	@[ -f .env ] || cp .env.example .env
	$(COMPOSE) up -d --build --wait
	@echo "REGAIN is up: https://localhost"

down:
	$(COMPOSE) down

logs:
	$(COMPOSE) logs -f --tail=100

ps:
	$(COMPOSE) ps

test: test-api test-web   ## All unit + integration tests

test-api:      ## API integration tests against the real Postgres test database
	$(COMPOSE) up -d --wait db redis
	$(COMPOSE) run --rm --no-deps -v $(CURDIR)/apps/api:/app -e REGAIN_DATABASE_URL=postgresql+asyncpg://regain:regain@db:5432/regain_test api pytest -q

test-web:
	pnpm --filter @regain/web test && pnpm --filter @regain/web check:i18n

lint:
	$(COMPOSE) run --rm --no-deps -v $(CURDIR)/apps/api:/app api ruff check .
	pnpm --filter @regain/web typecheck

e2e:           ## Playwright smoke test against the running stack
	pnpm exec playwright test

bench:         ## Re-run the exercise-video benchmark in a container
	$(COMPOSE) --profile bench run --rm bench

reset:         ## Stop and DELETE all local data volumes
	$(COMPOSE) down -v

certs:         ## Export Caddy's local root CA (install it on phones/tablets to trust https://<LAN IP>)
	$(COMPOSE) cp web:/data/caddy/pki/authorities/local/root.crt ./regain-local-root.crt
	@echo "Wrote regain-local-root.crt"

lan-ip:
	@ipconfig getifaddr en0 2>/dev/null || hostname -I | awk '{print $$1}'
