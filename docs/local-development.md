# Local Development Guide

## 1. Prerequisites

- **Docker Desktop** (macOS/Windows) or Docker Engine + Compose v2 (Linux)
- Allocate at least **4 GB RAM** (6–8 GB recommended) in Docker Desktop Settings → Resources

## 2. First-Time Setup

```bash
cp .env.example .env
make up
```

`scripts/local-up.sh` will automatically:
1. Build `orbitnext/app:latest` from `docker/Dockerfile`.
2. Start MariaDB, Redis, `configurator`, `create-site`, `backend`, `frontend`, `websocket`, workers, and `scheduler`.
3. Create the default `frontend` site with `erpnext` and `orbitnext` installed.
4. Refresh the OrbitNext asset symlink, run `bench migrate`, and clear caches.

Open **http://localhost:8080** and sign in with `Administrator` and the `ADMIN_PASSWORD` from `.env`.

## 3. Making Code or Branding Changes

After editing files in `src/orbitnext/`:

```bash
make build
docker compose --env-file .env -f docker/compose.base.yml -f docker/compose.local.yml \
  up -d --pull never --force-recreate backend frontend websocket queue-short queue-long scheduler
docker compose --env-file .env -f docker/compose.base.yml -f docker/compose.local.yml \
  exec backend bench --site frontend migrate
docker compose --env-file .env -f docker/compose.base.yml -f docker/compose.local.yml \
  exec backend bench --site frontend clear-cache
```

## 4. Stopping & Resetting Local Data

- **Stop (keeps all data):** `make down`
- **Start again later:** `make up`
- **Wipe everything for a clean local reset:**
  ```bash
  docker compose --env-file .env -f docker/compose.base.yml -f docker/compose.local.yml down -v
  ```
  *(Never run `down -v` in production—`-v` deletes the `db-data` and `sites` volumes.)*
