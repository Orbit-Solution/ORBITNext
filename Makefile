# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

COMPOSE_LOCAL := docker compose --env-file .env -f docker/compose.base.yml -f docker/compose.local.yml
COMPOSE_PROD  := docker compose --env-file .env -f docker/compose.base.yml -f docker/compose.prod.yml
PORT          ?= 8080

.PHONY: help build up down kill clean logs ps backup headers headers-fix lint test

help:
	@echo "OrbitNext Development & Operations Commands:"
	@echo "  make build        Build the OrbitNext Docker image"
	@echo "  make up           Build and start local OrbitNext stack (http://localhost:8080)"
	@echo "  make down         Stop local stack (preserves DB and site volumes)"
	@echo "  make kill         Force-stop all OrbitNext containers and free port $(PORT)"
	@echo "  make clean        Remove local trash (__pycache__, .DS_Store, caches) and dangling Docker images"
	@echo "  make ps           Show local container status"
	@echo "  make logs         Follow backend logs"
	@echo "  make backup       Run a local database + files backup"
	@echo "  make headers      Check OrbitNext copyright headers across repo"
	@echo "  make headers-fix  Auto-prepend missing OrbitNext copyright headers"
	@echo "  make lint         Run ruff linter and header checks"
	@echo "  make test         Run automated pytest suite"

build:
	docker build -f docker/Dockerfile -t orbitnext/app:latest .
	docker build -f docker/Dockerfile.mcp -t orbitnext/mcp:latest .

up:
	bash scripts/local-up.sh

down:
	$(COMPOSE_LOCAL) down

kill:
	@echo "=== Stopping OrbitNext containers ==="
	-$(COMPOSE_LOCAL) down --remove-orphans
	@echo "=== Freeing port $(PORT) if occupied ==="
	@pids=$$(lsof -ti tcp:$(PORT) 2>/dev/null || true); \
	if [ -n "$$pids" ]; then \
		echo "Killing process(es) on port $(PORT): $$pids"; \
		kill -9 $$pids 2>/dev/null || true; \
	else \
		echo "Port $(PORT) is already free."; \
	fi

clean:
	@echo "=== Cleaning local trash and cache files ==="
	find . -type d \( -name "__pycache__" -o -name ".pytest_cache" -o -name ".ruff_cache" -o -name "*.egg-info" \) -not -path "./.git/*" -exec rm -rf {} +
	find . -type f \( -name "*.pyc" -o -name "*.pyo" -o -name ".DS_Store" \) -not -path "./.git/*" -delete
	rm -rf dist build
	@echo "=== Pruning dangling Docker images ==="
	-docker image prune -f

ps:
	$(COMPOSE_LOCAL) ps

logs:
	$(COMPOSE_LOCAL) logs -f backend

backup:
	bash scripts/backup.sh local

headers:
	python3 scripts/check_headers.py

headers-fix:
	python3 scripts/check_headers.py --fix

lint: headers
	ruff check src mcp_server scripts tests

test:
	pytest -v tests
