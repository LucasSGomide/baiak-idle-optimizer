PY ?= python3
CAPTURE := tools/socket-capture

# Overridable on the command line: make socket-capture duration=30m label=post-respec
duration ?= 15m
label    ?=
force    ?=

LABEL_ARG = $(if $(label),--label $(label))
FORCE_ARG = $(if $(force),--force)

.DEFAULT_GOAL := help
.PHONY: help socket-capture capture-compare

help:  ## show this help
	@grep -hE '^[a-z-]+:.*##' $(MAKEFILE_LIST) | sort | awk -F':.*##' '{printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'
	@echo ''
	@echo '  variables: duration=15m label=<what-changed> force=1'

socket-capture:  ## record a fixed window (default 15m) and write it to measurements/
	$(PY) $(CAPTURE)/sink.py --duration $(duration)
	$(PY) $(CAPTURE)/report.py --measurement $(LABEL_ARG) $(FORCE_ARG)

capture-compare:  ## before=<file> after=<file> — compare two runs (.json or .ndjson)
	@test -n "$(before)" -a -n "$(after)" || \
		{ echo 'usage: make capture-compare before=<file> after=<file>'; exit 2; }
	$(PY) $(CAPTURE)/report.py --diff $(before) $(after) --measurement $(LABEL_ARG) $(FORCE_ARG)
