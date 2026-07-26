PY ?= python3
PNPM ?= pnpm
CAPTURE := tools/socket-capture
API := $(PNPM) --filter api

# Overridable on the command line: make socket-capture duration=30m label=post-respec
duration ?= 15m
label    ?=
force    ?=

LABEL_ARG = $(if $(label),--label $(label))
FORCE_ARG = $(if $(force),--force)

.DEFAULT_GOAL := help
.PHONY: help socket-capture capture-compare \
	setup db-up db-down db-reset db-generate db-migrate db-psql \
	api-dev api-build api-lint api-format check test test-unit test-integration

help:  ## show this help
	@grep -hE '^[a-z-]+:.*##' $(MAKEFILE_LIST) | sort | awk -F':.*##' '{printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'
	@echo ''
	@echo '  variables: duration=15m label=<what-changed> force=1 name=<migration-name>'

socket-capture:  ## record a fixed window (default 15m) and write it to measurements/
	$(PY) $(CAPTURE)/sink.py --duration $(duration)
	$(PY) $(CAPTURE)/report.py --measurement $(LABEL_ARG) $(FORCE_ARG)

capture-compare:  ## before=<file> after=<file> — compare two runs (.json or .ndjson)
	@test -n "$(before)" -a -n "$(after)" || \
		{ echo 'usage: make capture-compare before=<file> after=<file>'; exit 2; }
	$(PY) $(CAPTURE)/report.py --diff $(before) $(after) --measurement $(LABEL_ARG) $(FORCE_ARG)

setup:  ## install workspace deps and create packages/api/.env from the example
	$(PNPM) install
	@test -f packages/api/.env || cp packages/api/.env.example packages/api/.env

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

db-psql:  ## open a psql shell on the local Postgres
	docker compose exec postgres psql -U tibia -d tibia_idle

api-dev:  ## run the API against the local Postgres
	$(API) start:dev

api-build:  ## compile the API with tsc (required before any SST deploy — gotcha #1)
	$(API) build

api-lint:  ## lint packages/api with oxlint
	$(API) lint

api-format:  ## format the workspace with prettier
	$(PNPM) format

test-unit:  ## run the back-end unit tests
	$(API) test

test-integration:  ## run the back-end integration tests (needs Docker)
	$(API) test:integration

test: test-unit test-integration  ## run every back-end test suite

check: api-lint api-build test  ## lint, build and test — what CI runs
