# root

Everything outside `packages/`: Compose files, nginx, the start script, the MongoDB bootstrap, CI and end-to-end checks. The production procedure is [deployment.md](../deployment.md); the stack as a whole is in [architecture.md](../architecture.md).

| Path | Role |
|---|---|
| `docker-compose.yml` | Production stack: client (nginx), server, telegram-bot, mongo, redis, backup, with health checks and `depends_on` conditions |
| `docker-compose.dev.yml` | Development override: dev client with source mounts, dev server image target, loopback-published database ports and the `expense-buddy-proxy` nginx on port 8080 |
| `nginx.conf` | The development proxy only (one origin in front of the CRA dev server and the API) |
| `packages/client/nginx/`, `nginx.conf`, `nginx.tls.conf` | The production web server inside the client image |
| `docker/mongo/` | `entrypoint.sh` and `bootstrap.sh`: key file, replica set initiation, root and application users |
| `start.sh` | `./start.sh` starts the production stack; `./start.sh --dev` starts it with the override |
| `.env.example` | Every setting, with comments; copy to `.env` |
| `certs/` | `fullchain.pem` and `privkey.pem` for TLS, mounted read-only (`TLS_CERT_DIR` changes the folder) |
| `.github/workflows/ci.yml` | CI jobs: server (lint, jest), client (lint, jest, build), telegram-bot, backup, and Compose and nginx configuration |
| `e2e/` | Per-phase demo and check scripts (`phase5` to `phase8`); `e2e/phase8/checks/` holds the Phase 8 checks that CI and the runbook use |
| `docs/` | This documentation |

## Web entry

In production only the client container is published, on ports 80 and 443. At start `05-select-site.sh` picks the site: HTTPS with a redirect from HTTP when `certs/fullchain.pem` and `privkey.pem` exist; plain HTTP only when `NGINX_ALLOW_PLAIN_HTTP=true` (local use); otherwise the container refuses to start.

| Location | Behaviour |
|---|---|
| `= /graphql` | Proxied to the server; the only path that reaches it |
| `/internal/` and `= /healthz` | 404 |
| `/static/` | Hashed build files, cached for a year |
| `= /index.html` | `Cache-Control: no-store` |
| anything else | The app shell, so client-side routes survive a reload |

Security headers (`security-headers.conf`) are repeated in every location that sets its own `add_header`, because nginx drops inherited ones there.

## Ports

| Where | Port | Notes |
|---|---|---|
| Production host | 80, 443 | client container |
| Production host | `127.0.0.1:APP_SERVER_PORT` (8000) | server, for host-side probes; not reachable from outside |
| Development | 8080 | proxy: use this one |
| Development | `APP_CLIENT_PORT` (3000), `127.0.0.1:8000`, `127.0.0.1:27017`, `127.0.0.1:6379` | direct access to the dev client, server, MongoDB and Redis |

## Persistent data

Named volumes `mongo` and `redis` hold the databases. The backup worker's safety dumps are written to `packages/backup/safety-dumps/`. The backup worker ([backup](backup.md)) dumps the database to Google Drive.
