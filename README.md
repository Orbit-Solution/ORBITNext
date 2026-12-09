# OrbitNext

Enterprise ERP platform built on **Frappe / ERPNext v16.55.0** with custom **OrbitNext** branding, dark theme, production Docker orchestration, and a modular `src/orbitnext/` architecture ready for enterprise extensions (such as OCR and AI workflows).

---

## Repository Structure

```text
orbitnext/
├── src/orbitnext/          # Unified OrbitNext Frappe app (branding, common, future features)
│   ├── hooks.py            # Central Frappe hooks
│   ├── modules.txt         # Registered Frappe modules
│   ├── branding/           # Dark theme, logo, and site-branding hooks
│   ├── common/             # Shared utilities
│   └── public/             # Static CSS, JS, and SVG/PNG brand assets
├── docker/                 # Production Dockerfile, Compose files (base, local, prod), Nginx
├── scripts/                # Operational scripts (local-up, deploy, backup, restore, check_headers)
├── docs/                   # OrbitNext architecture, local dev, production & feature guides
├── .github/workflows/      # CI (headers, ruff lint, compose validation) & CD (AWS deploy)
├── ocr_research.md         # Evaluation of free open-source & cloud OCR providers
├── pyproject.toml          # Root Python package & Ruff configuration
├── .env.example            # Environment variable template (copy to .env)
└── Makefile                # Developer & operations shortcuts
```

---

## Prerequisites

- **Docker** & **Docker Compose v2** (`docker compose`)
- **Git**
- **Python 3.11+** (optional, for local linting / header checks)
- At least **4 GB RAM** allocated to Docker (6–8 GB recommended)

---

## Quick Start (Local Development)

1. **Create your `.env` file:**
   ```bash
   cp .env.example .env
   ```

2. **Build and start the entire stack:**
   ```bash
   make up
   ```
   *(Or run `bash scripts/local-up.sh` directly.)*

3. **Open OrbitNext in your browser:**
   - URL: **http://localhost:8080**
   - Username: `Administrator`
   - Password: the `ADMIN_PASSWORD` value from your `.env`

---

## Everyday Commands (`Makefile`)

| Command | Description |
| :--- | :--- |
| `make up` | Build image, start local stack, create site (first run), and apply OrbitNext branding |
| `make down` | Stop containers while **preserving** database and site volumes |
| `make kill` | Force-stop all OrbitNext containers and free port `8080` (or `PORT=<port> make kill`) |
| `make clean` | Remove local trash (`__pycache__`, `*.pyc`, `.DS_Store`, caches) and prune dangling Docker images |
| `make build` | Rebuild the `orbitnext/app:latest` Docker image |
| `make ps` | Check status of all running containers |
| `make logs` | Follow live `backend` (Gunicorn/Frappe) logs |
| `make backup` | Run a local database + files backup |
| `make headers` | Verify all source files contain the OrbitNext copyright header |
| `make headers-fix` | Auto-prepend missing OrbitNext copyright headers |
| `make lint` | Run header checks and Ruff linter |

---

## Production Deployment (Summary)

1. Provision an Ubuntu server (e.g., AWS Lightsail / EC2) with Docker & Docker Compose v2.
2. Clone this repository and create `.env` from `.env.example` with strong `DB_PASSWORD`, `ADMIN_PASSWORD`, `SITE_NAME`, `SITES_RULE`, and `LETSENCRYPT_EMAIL`.
3. Point your domain's DNS `A` record to the server IP.
4. Build and start with Traefik v3 automatic HTTPS:
   ```bash
   docker build -f docker/Dockerfile -t orbitnext/app:latest .
   docker compose --env-file .env -f docker/compose.base.yml -f docker/compose.prod.yml up -d
   ```
5. Create the production site (first time only):
   ```bash
   docker compose --env-file .env -f docker/compose.base.yml -f docker/compose.prod.yml exec backend \
     bench new-site "$SITE_NAME" \
       --mariadb-user-host-login-scope='%' \
       --db-root-username=root \
       --db-root-password="$DB_PASSWORD" \
       --admin-password="$ADMIN_PASSWORD" \
       --install-app erpnext \
       --install-app orbitnext \
       --set-default
   ```
6. Subsequent updates run automatically on push to `main` via `.github/workflows/deploy.yml` (which SSHes into the server and runs `scripts/deploy.sh`).

---

## Documentation

- [Architecture Guide](docs/architecture.md) — How containers, Nginx, Gunicorn, MariaDB, Redis, and `src/orbitnext/` work together.
- [MCP Server Guide](docs/mcp-guide.md) — Subscription-based OrbitNext MCP setup, tools, RBAC, and client connection guide.
- [Local Development Guide](docs/local-development.md) — Detailed local setup, debugging, and asset rebuild workflows.
- [Production Deployment Runbook](docs/production-deployment.md) — AWS setup, HTTPS, GitHub Secrets, backups, and restore procedures.
- [Adding New Features](docs/adding-new-features.md) — How to add new modules inside `src/orbitnext/<feature>/`.
- [OCR Provider Research](ocr_research.md) — Comparison of free open-source and cloud OCR engines for Phase 4.

---

## Code Header Policy

Every source file carries the fixed OrbitNext copyright header. You never need to type it manually—run `make headers-fix` (or install `pre-commit`) and it is added automatically.

---

© 2026 **OrbitNext (Pvt) Ltd.** All rights reserved. Proprietary and confidential.
