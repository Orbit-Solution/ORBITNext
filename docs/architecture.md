# OrbitNext System Architecture

## 1. Full-Stack Monolith in Containers

OrbitNext is built on **Frappe / ERPNext v16.55.0**. Rather than maintaining separate frontend and backend repositories, both UI assets (HTML/CSS/JS) and Python server logic live inside a single Docker image (`orbitnext/app:latest`) built by `docker/Dockerfile`.

At runtime, Docker Compose splits the workload into specialized containers from that same image:

```text
Browser / Client
   │  HTTPS :443 (Production via Traefik)  |  HTTP :8080 (Local)
   ▼
[frontend — Nginx :8080]
   ├── Static CSS / JS / SVG Logos ──▶ Shared `sites` volume (fast, bypasses Python)
   ├── Real-time Socket.IO events  ──▶ [websocket — Node :9000] ──▶ [redis-queue]
   └── Dynamic pages & API calls   ──▶ [backend — Python Gunicorn :8000]
                                          ├── Reads/writes data ──▶ [db — MariaDB 11.8]
                                          ├── Session/app cache ──▶ [redis-cache — Redis 7.4]
                                          └── Background jobs   ──▶ [redis-queue — Redis 7.4]
                                                                          │
                                                                          ▼
                                                         [queue-short / queue-long / scheduler]
```

## 2. Container Roles (`docker/compose.base.yml`)

| Service | Purpose |
| :--- | :--- |
| `db` | MariaDB 11.8 storing all ERPNext and OrbitNext tables in the `db-data` volume. |
| `redis-cache` | In-memory cache for fast Frappe lookups and sessions. |
| `redis-queue` | Message queue for background jobs and Socket.IO pub/sub. |
| `configurator` | One-shot init container writing `sites/apps.txt` and `sites/common_site_config.json`. |
| `backend` | Python Gunicorn server (`:8000`) running Frappe, ERPNext, and `orbitnext`. |
| `frontend` | Nginx server (`:8080`) serving static assets and reverse-proxying to `backend` and `websocket`. |
| `websocket` | Node.js Socket.IO server (`:9000`) for live notifications and progress bars. |
| `queue-short` / `queue-long` | Background workers for emails, PDFs, imports, and heavy reports. |
| `scheduler` | Triggers scheduled and recurring ERPNext jobs. |

## 3. Application Code Layout (`src/orbitnext/`)

All OrbitNext customizations live inside `src/orbitnext/` and are installed into Frappe via the root `pyproject.toml`:

- `src/orbitnext/hooks.py` — Central registry connecting CSS/JS assets, `boot_session`, and `after_install`/`after_migrate` hooks.
- `src/orbitnext/modules.txt` — Declares Frappe modules (`Branding`, `Common`, and future modules like `OCR`).
- `src/orbitnext/branding/` — Dark theme, logo, favicon, and site settings automation.
- `src/orbitnext/common/` — Shared Python helpers reused across features.
- `src/orbitnext/public/` — Static assets served at `/assets/orbitnext/...`.
