# Production Deployment Runbook

## 1. Server Preparation (AWS Lightsail / EC2 Ubuntu)

1. Install Docker Engine and Docker Compose v2.
2. Open firewall ports **22** (SSH), **80** (HTTP / ACME challenge), and **443** (HTTPS).
3. Point your domain DNS `A` record (e.g., `erp.orbitnext.io`) to the server's static IP.
4. Clone the repository:
   ```bash
   cd /home/ubuntu
   git clone <your-orbitnext-repo-url> ORBITNext
   cd ORBITNext
   ```

## 2. Configure Production Secrets (`.env`)

```bash
cp .env.example .env
```

Edit `.env` and set strong, unique values:
- `SITE_NAME=erp.orbitnext.io`
- `DB_PASSWORD=<strong-random-password>`
- `ADMIN_PASSWORD=<strong-random-password>`
- `SITES_RULE=Host(\`erp.orbitnext.io\`)`
- `LETSENCRYPT_EMAIL=devops@orbitnext.io`
- `S3_BACKUP_BUCKET=<optional-s3-bucket-name>`

*(Never commit `.env` to Git.)*

## 3. First-Time Production Boot

```bash
docker build -f docker/Dockerfile -t orbitnext/app:latest .
docker compose --env-file .env -f docker/compose.base.yml -f docker/compose.prod.yml up -d
```

Create the production site once `configurator` completes:

```bash
source .env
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

Traefik v3 (`proxy`) automatically provisions and renews Let's Encrypt TLS certificates for your domain.

## 4. Automated CI/CD (GitHub Actions)

`.github/workflows/deploy.yml` deploys automatically on every push to `main` (or manual dispatch). Configure these **GitHub Repository Secrets**:
- `AWS_HOST` — Server IP or hostname
- `AWS_USER` — SSH user (e.g., `ubuntu`)
- `AWS_SSH_KEY` — Private SSH key
- `AWS_FINGERPRINT` — Server SSH host key fingerprint

Each deploy executes `scripts/deploy.sh`, which runs a pre-deploy backup, rebuilds the image, recreates app containers without touching `db` or `redis`, runs `bench migrate`, clears caches, and restarts app services.

## 5. Backups & Disaster Recovery

- **Manual backup:** `bash scripts/backup.sh prod` (backs up DB + files, and syncs to `S3_BACKUP_BUCKET` if configured).
- **Automated nightly backup (cron on Ubuntu host):**
  ```cron
  0 2 * * * cd /home/ubuntu/ORBITNext && bash scripts/backup.sh prod >> /var/log/orbitnext-backup.log 2>&1
  ```
- **Restore from backup:**
  ```bash
  bash scripts/restore.sh sites/erp.orbitnext.io/private/backups/<backup>_database.sql.gz prod
  ```
