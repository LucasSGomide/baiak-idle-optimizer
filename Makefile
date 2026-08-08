PNPM ?= pnpm
API := $(PNPM) --filter api
WEB := $(PNPM) --filter web
DUMPS := .dumps

.DEFAULT_GOAL := help
.PHONY: help \
	setup dev env-files db-up db-down db-reset db-generate db-migrate db-seed-reference db-psql \
	db-dump db-restore \
	character-snapshot capture-reload attack-reconcile crit-multiplier boss-qualify \
	api-dev api-build api-lint api-lint-fix api-typecheck api-format api-format-check api-openapi \
	web-dev web-build web-lint web-lint-fix web-typecheck web-codegen codegen codegen-check \
	capture-selftest roadmap-sync roadmap-check \
	check check-fast test test-unit test-integration test-coverage \
	test-web-unit test-web-integration

help:  ## show this help
	@grep -hE '^[a-z-]+:.*##' $(MAKEFILE_LIST) | sort | awk -F':.*##' '{printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'
	@echo ''
	@echo '  variables: name=<migration-name>  file=<dump-path>'
	@echo ''
	@echo '  recording a capture is not a make target: install tools/socket-capture and press'
	@echo '  Record on the game page, with `make dev` running.'

setup:  ## install workspace deps and create each package's .env from the example
	$(PNPM) install
	$(MAKE) env-files

dev: SHELL := /bin/bash
dev:  ## everything needed to develop: Postgres, migrations, the API and the Vite dev server
	$(MAKE) env-files
	$(MAKE) db-up
	$(MAKE) db-migrate
	@echo '--- api + web dev servers (ctrl-c stops both) ---'
	@# `wait -n` returns as soon as either server exits, and the trap stops the survivor — so a
	@# crashed API never leaves Vite running against nothing. Needs bash for `wait -n`.
	@trap 'kill $$api $$web 2>/dev/null' INT TERM EXIT; \
		$(MAKE) --no-print-directory api-dev & api=$$!; \
		$(MAKE) --no-print-directory web-dev & web=$$!; \
		wait -n

env-files:  ## create packages/api/.env and packages/web/.env from their examples if missing
	@# Both are gitignored. `src/config` in each package validates at startup, so a missing web
	@# .env is a blank page, not a warning — creating it is part of every entry point.
	@test -f packages/api/.env || cp packages/api/.env.example packages/api/.env
	@test -f packages/web/.env || cp packages/web/.env.example packages/web/.env

db-up:  ## start the local Postgres (pinned to the version the test harness boots)
	docker compose up -d --wait

db-down:  ## stop the local Postgres, keeping the named volume
	docker compose down

db-reset:  ## drop the Postgres volume and re-apply every migration from scratch
	docker compose down -v
	$(MAKE) db-up
	$(MAKE) db-migrate

db-generate:  ## name=<migration-name> — generate a migration from the drizzle schemas
	@test -n "$(name)" || { echo 'usage: make db-generate name=<migration-name>'; exit 2; }
	$(API) db:generate --name=$(name)

db-migrate:  ## apply the committed migrations to the local Postgres
	$(API) db:migrate

db-seed-reference:  ## load the committed reference data (idempotent — re-run after a game deploy)
	$(API) db:seed:reference

character-snapshot:  ## capture every character from the game API into immutable snapshots
	$(API) character:snapshot

capture-reload:  ## id=<captureId> — re-derive one loaded capture from its stored file (take a db-dump first)
	@test -n "$(id)" || { echo 'usage: make capture-reload id=68'; exit 2; }
	$(API) capture:reload $(id)

attack-reconcile:  ## captures="30 31" — count attacks against the damage the combat log accounts for (roadmap 38 gap A)
	@test -n "$(captures)" || { echo 'usage: make attack-reconcile captures="30 31 32"'; exit 2; }
	$(API) attack:reconcile $(captures)

crit-multiplier:  ## recompute the crit damage multiplier per character, element and foe (roadmap 38 gap B)
	$(API) crit:multiplier $(captures)

boss-qualify:  ## captures="68 69" — judge boss runs against the pre-registered thresholds, before reading any damage (roadmap 49)
	@test -n "$(captures)" || { echo 'usage: make boss-qualify captures="68 69 70 71"'; exit 2; }
	$(API) boss:qualify $(captures)

db-psql:  ## open a psql shell on the local Postgres
	docker compose exec postgres psql -U tibia -d tibia_idle

db-dump:  ## snapshot the local Postgres into .dumps/ (gzipped, gitignored)
	@# The local database holds the only copy of the character snapshots and everything hanging off
	@# them, and `.captures/` is not a backup — see CLAUDE.md. This is. Take one before anything
	@# that rewrites data: a migration you have not run before, a seeder change, a bulk delete.
	@#
	@# `--clean --if-exists` is what makes the dump replayable over a *live* database, so restoring
	@# never wants the volume dropped. The gzip runs on the host, so the dump lands outside the
	@# volume it is protecting.
	@mkdir -p $(DUMPS)
	@out=$(DUMPS)/tibia_idle-$$(date -u +%Y%m%dT%H%M%SZ).sql.gz; \
		docker compose exec -T postgres pg_dump -U tibia -d tibia_idle --clean --if-exists \
			| gzip > $$out; \
		echo "wrote $$out ($$(du -h $$out | cut -f1))"

db-restore:  ## file=<path> — replay a dump over the local Postgres, OVERWRITING what is there
	@# Deliberately has no default `file`: this drops and recreates every object it touches, so
	@# picking the newest dump on the user's behalf is not a favour. It is also denied to agents in
	@# .claude/settings.json alongside `db-reset`.
	@test -n "$(file)" || { \
		echo 'usage: make db-restore file=<dump-path>'; \
		echo "newest:  $$(ls -1t $(DUMPS)/*.sql.gz 2>/dev/null | head -1 || echo 'no dumps yet')"; \
		exit 2; }
	@test -f "$(file)" || { echo 'no such dump: $(file)'; exit 2; }
	gunzip -c "$(file)" \
		| docker compose exec -T postgres psql -U tibia -d tibia_idle \
			-v ON_ERROR_STOP=1 --quiet -o /dev/null
	@echo 'restored $(file)'

api-dev:  ## run the API against the local Postgres
	$(API) start:dev

api-build:  ## compile the API with tsc (required before any SST deploy — gotcha #1)
	$(API) build

api-lint:  ## lint packages/api with oxlint (includes the architecture import rules)
	$(API) lint

api-lint-fix:  ## lint packages/api and apply every autofix
	$(API) lint:fix

api-typecheck:  ## typecheck packages/api including the test files (api-build skips them)
	$(API) typecheck

api-openapi:  ## write packages/api/openapi.json — the input the web client is generated from
	$(API) openapi:emit

web-dev:  ## run the Vite dev server
	$(WEB) dev

web-build:  ## production build of the front-end
	$(WEB) build

web-lint:  ## lint packages/web with oxlint (includes the architecture import rules)
	$(WEB) lint

web-lint-fix:  ## lint packages/web and apply every autofix
	$(WEB) lint:fix

web-typecheck:  ## typecheck packages/web including the test files
	$(WEB) typecheck

web-codegen:  ## regenerate the Orval client from the committed openapi.json
	$(WEB) codegen

codegen:  ## re-emit the spec and regenerate the client — run after any API contract change
	$(MAKE) api-openapi
	$(MAKE) web-codegen

codegen-check:  ## fail if the checked-in spec or client is stale (part of `make check`)
	@# Compares the files before and after regenerating, rather than against git: the question is
	@# "is the checked-in output current?", which must be answerable with other work uncommitted.
	@rm -rf .codegen-check && mkdir -p .codegen-check/generated
	@cp packages/api/openapi.json .codegen-check/openapi.json 2>/dev/null || true
	@cp -r packages/web/src/api/generated/. .codegen-check/generated/ 2>/dev/null || true
	@$(MAKE) --no-print-directory codegen
	@diff -u .codegen-check/openapi.json packages/api/openapi.json \
		&& diff -ru .codegen-check/generated packages/web/src/api/generated \
		|| { rm -rf .codegen-check; \
		     echo 'openapi.json / the Orval client are stale — run `make codegen` and commit.'; exit 1; }
	@rm -rf .codegen-check

api-format:  ## format the workspace with prettier
	$(PNPM) format

api-format-check:  ## fail if anything in the workspace is unformatted
	$(PNPM) format:check

test-unit:  ## run the back-end unit tests
	$(API) test

test-integration:  ## run the back-end integration tests (needs Docker)
	$(API) test:integration

test-coverage:  ## run the back-end unit tests with a coverage report
	$(API) test:coverage

test-web-unit:  ## run the front-end unit/component tests
	$(WEB) test

test-web-integration:  ## run the front-end integration tests (real hooks + MSW, jsdom)
	$(WEB) test:integration

capture-selftest:  ## run the capture userscript's self-test (no Docker, no database, no network)
	@# In the gate because the userscript auto-updates from `main`: a push reaches the browser with
	@# no review step, so this is the only thing standing between the two.
	node tools/socket-capture/selftest.mjs

roadmap-sync:  ## recompute every derived status and table under docs/ from the docs themselves
	python3 scripts/roadmap_sync.py

roadmap-check:  ## fail if any docs/ table is stale or a dependency does not add up
	@# In the gate for the same reason as codegen-check: the roadmap README is the source of truth
	@# for what to pick up next, and a stale one is worse than no table at all.
	python3 scripts/roadmap_sync.py --check

test: test-unit test-integration test-web-unit test-web-integration  ## run every test suite

check-fast: api-format-check api-lint api-typecheck web-lint web-typecheck test-unit test-web-unit test-web-integration capture-selftest roadmap-check  ## every gate that does not need Docker

check: check-fast api-build web-build codegen-check test-integration  ## the full gate — run it by hand before you call work done
