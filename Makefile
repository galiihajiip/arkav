SHELL := /bin/bash
COMPOSE := docker compose
TEST_DB := postgresql+asyncpg://regain:regain@db:5432/regain_test
API_RUN := $(COMPOSE) run --rm --no-deps -T -v $(CURDIR)/apps/api:/app api

.PHONY: up demo brand brand-trace down logs ps test test-api test-web lint security backup restore e2e bench reset certs lan-ip seed-demo api-client authz-doc load lighthouse screenshots exemplars lighthouse screenshots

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
	$(COMPOSE) run --rm --no-deps -v $(CURDIR)/apps/api:/app -e REGAIN_DATABASE_URL=$(TEST_DB) api \
	  pytest -q -p no:cacheprovider --cov --cov-report=term:skip-covered --cov-report=html:htmlcov

test-web:
	pnpm --filter @regain/vision test && pnpm --filter @regain/speech test && pnpm --filter @regain/cognition test && pnpm --filter @regain/api-client test
	pnpm --filter @regain/ui-tokens test && pnpm --filter @regain/i18n test && pnpm --filter @regain/i18n check
	pnpm --filter @regain/web test

lint:
	$(COMPOSE) run --rm --no-deps -v $(CURDIR)/apps/api:/app api ruff check .
	pnpm --filter @regain/web typecheck && pnpm --filter @regain/api-client typecheck
	pnpm --filter @regain/ui-tokens typecheck && pnpm --filter @regain/i18n typecheck && pnpm --filter @regain/speech typecheck
	pnpm --filter @regain/vision typecheck && pnpm --filter @regain/cognition typecheck

security:       ## Secrets scan (git history), dependency audits (npm prod + dev high, Python lock), live security headers
	docker run --rm -v $(CURDIR):/repo ghcr.io/gitleaks/gitleaks:latest git /repo --no-banner --redact --config /repo/.gitleaks.toml
	pnpm audit --prod --audit-level low
	pnpm audit --audit-level high
	uvx pip-audit -r apps/api/requirements.lock --disable-pip --no-deps --progress-spinner off
	python3 scripts/check_headers.py https://localhost

backup:         ## Dump the database to backups/regain-<time>.sql.gz (keep dumps encrypted and off this machine)
	mkdir -p backups
	$(COMPOSE) exec -T db pg_dump -U regain --no-owner --clean --if-exists regain | gzip > backups/regain-$$(date +%Y%m%d-%H%M%S).sql.gz
	@ls -1t backups | head -1

restore:        ## Replace the database with a dump: make restore FILE=backups/regain-....sql.gz [DB=regain]
	@test -n "$(FILE)" || (echo "usage: make restore FILE=backups/regain-YYYYmmdd-HHMMSS.sql.gz" && exit 1)
	gunzip -c $(FILE) | $(COMPOSE) exec -T db psql -U regain -v ON_ERROR_STOP=1 -q $(or $(DB),regain)

# macOS: keep the display awake during browser tests. With the display asleep, headless WebKit's hit-testing breaks
# ("<html> intercepts pointer events" on every click), which fails the phone-webkit project (Block 12 finding).
KEEP_AWAKE := $(shell command -v caffeinate >/dev/null 2>&1 && echo "caffeinate -d -i -u")

e2e:           ## Playwright smoke test against the running stack
	$(KEEP_AWAKE) pnpm exec playwright test

bench:         ## Re-run the exercise-video benchmark in a container
	$(COMPOSE) --profile bench run --rm bench

reset:         ## Stop and DELETE all local data volumes
	$(COMPOSE) down -v

certs:         ## Export Caddy's local root CA (install it on phones/tablets to trust https://<LAN IP>)
	$(COMPOSE) cp web:/data/caddy/pki/authorities/local/root.crt ./regain-local-root.crt
	@echo "Wrote regain-local-root.crt"

lan-ip:
	@ipconfig getifaddr en0 2>/dev/null || hostname -I | awk '{print $$1}'

brand-trace:   ## Re-trace the wordmark from brand/source into brand/logo-paths.json (only when the artwork changes)
	uv run --quiet --with potracer --with pillow --with numpy --with scipy python brand/trace.py

brand:         ## Regenerate every logo asset (SVG, PNG, favicon.ico, OG card, PDF wordmark, src/brand/logoPaths.ts)
	python3 brand/build.py
	node brand/raster.mjs

demo:          ## Pitch/video demo: stack in demo mode + synthetic accounts and story → https://localhost/#/demo
	@[ -f .env ] || cp .env.example .env
	-node scripts/make-exemplars.mjs   # demo camera clips (needs the local dataset; skipped if missing)
	REGAIN_DEMO_MODE=true $(COMPOSE) up -d --build --wait
	$(COMPOSE) exec api python -m app.seed --demo
	@echo "Demo ready: https://localhost/#/demo  (stop with: make up, which turns demo mode off)"

seed-demo:     ## Add SYNTHETIC demo accounts + 3 weeks of practice to the running stack (password in apps/api/app/seed.py)
	$(COMPOSE) exec api python -m app.seed --demo

api-client:    ## Refresh apps/api/openapi.json and the generated TypeScript client after changing the API
	$(API_RUN) python -c "import json; from app.main import create_app; print(json.dumps(create_app().openapi(), indent=1))" > apps/api/openapi.json
	pnpm --filter @regain/api-client generate

authz-doc:     ## Regenerate docs/api/AUTHZ.md from the authorisation matrix in code
	@mkdir -p docs/api
	$(API_RUN) python -m app.core.authz > docs/api/AUTHZ.md

load:          ## Load sanity: hundreds of concurrent offline-sync uploads against a real uvicorn (test database)
	$(COMPOSE) up -d --wait db redis
	$(COMPOSE) run --rm --no-deps -v $(CURDIR)/apps/api:/app -e REGAIN_DATABASE_URL=$(TEST_DB) \
	  -e REGAIN_REDIS_URL=redis://redis:6379/2 -e REGAIN_RL_REGISTER_PER_IP=100000 \
	  -e REGAIN_RL_LOGIN_PER_IP=100000 api sh -c \
	  "alembic upgrade head && python -m app.seed && (uvicorn app.main:app --port 8001 --workers 2 --log-level warning &) \
	   && python scripts/load_sync.py --base http://127.0.0.1:8001 $(LOAD_ARGS)"

lighthouse:    ## Lighthouse accessibility/best-practices on every screen (needs `make up`); writes docs/ui/lighthouse.json
	node scripts/lighthouse.mjs

screenshots:   ## Device-matrix screenshots into docs/ui/screenshots (needs `make up`)
	REGAIN_SCREENSHOTS=1 pnpm exec playwright test --project=desktop-chromium e2e/layout.spec.ts

exemplars:     ## Optional example videos for exercise setup, from the local dataset (local use only; see LICENSES.md)
	node scripts/make-exemplars.mjs
