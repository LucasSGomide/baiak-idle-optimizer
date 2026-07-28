PY ?= python3
PNPM ?= pnpm
CAPTURE := tools/socket-capture
API := $(PNPM) --filter api
WEB := $(PNPM) --filter web

# Overridable on the command line: make socket-capture duration=30m
duration ?= 15m
label    ?=

.DEFAULT_GOAL := help
.PHONY: help socket-capture \
	setup dev env-files db-up db-down db-reset db-generate db-migrate db-seed-reference db-psql \
	character-snapshot capture-load capture-report \
	api-dev api-build api-lint api-lint-fix api-typecheck api-format api-format-check api-openapi \
	web-dev web-build web-lint web-lint-fix web-typecheck web-codegen codegen codegen-check \
	check check-fast test test-unit test-integration test-coverage \
	test-web-unit test-web-integration

help:  ## show this help
	@grep -hE '^[a-z-]+:.*##' $(MAKEFILE_LIST) | sort | awk -F':.*##' '{printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'
	@echo ''
	@echo '  variables: duration=15m label=<what-changed> name=<migration-name> id=<captureId>'

socket-capture:  ## record a fixed window (default 15m) into tools/socket-capture/captures/
	@# Recording and reporting are separate steps now that the report is the app's: `capture-load`
	@# streams the file into Postgres and `capture-report` renders it into measurements/.
	$(PY) $(CAPTURE)/sink.py --duration $(duration)
	@echo 'recorded. next: make capture-load file=<the .ndjson filename above>, then make capture-report id=<id>'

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

capture-load:  ## file=<name.ndjson> — stream a socket capture into the capture and wave tables
	@# A bare filename resolves against CAPTURE_SOURCE_ROOT (tools/socket-capture/captures by
	@# default) inside the CLI, so no `abspath` here — that would pin it to the repo root and turn
	@# every bare name into a file that does not exist. An absolute path still works.
	@test -n "$(file)" || { echo 'usage: make capture-load file=<name.ndjson>'; exit 2; }
	$(API) capture:load $(file)

capture-report:  ## id=<captureId> label=<what-changed> — write a markdown report into measurements/
	@test -n "$(id)" || { echo 'usage: make capture-report id=<captureId> [label=<what-changed>]'; exit 2; }
	$(API) capture:report $(id) $(label)

db-psql:  ## open a psql shell on the local Postgres
	docker compose exec postgres psql -U tibia -d tibia_idle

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

codegen-check:  ## fail if the checked-in spec or client is stale (what CI runs)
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

test: test-unit test-integration test-web-unit test-web-integration  ## run every test suite

check-fast: api-format-check api-lint api-typecheck web-lint web-typecheck test-unit test-web-unit test-web-integration  ## every gate that does not need Docker

check: check-fast api-build web-build codegen-check test-integration  ## the full gate — what CI runs
