# ExpenseBuddy

A family finance tracker. Members of a family record purchases (by hand, from CSV, or from photos of Lidl, Biedronka and Auchan receipts), family income, a household inventory and shopping lists. A Telegram bot shows summaries and adds purchases from chat; a backup worker copies the database to Google Drive. The interface is English or Polish; amounts are in złoty.

| Package | What it is |
|---|---|
| `packages/server` | Node 22, graphql-yoga 5 (GraphQL), Mongoose 6, Joi, JWT with a Redis revocation list |
| `packages/client` | React 18 single-page app (Create React App), Apollo Client, Base Web |
| `packages/telegram-bot` | grammy bot that talks to the server's internal API |
| `packages/backup` | node-cron worker: encrypted MongoDB dumps to Google Drive, restore tools |

Data: MongoDB 4.2 (single-node replica set) and Redis 7. Everything runs under Docker Compose behind nginx.

## Run it locally

Requirements: Docker with Compose v2, and Node 22 with Yarn 1 if you want to run tests outside Docker.

```bash
cp .env.example .env     # then fill the values marked REQUIRED
./start.sh --dev         # builds and starts the development stack
```

The file `.env.example` explains every setting. The required ones are the three JWT secrets (32 or more characters each), the MongoDB and Redis passwords, `MONGO_KEYFILE_SECRET`, `BACKUP_ENCRYPTION_KEY` and an SMTP account for the verification and reset emails; [docs/deployment.md](docs/deployment.md#environment-variables) lists them all with the commands that generate them.

Open the app at **http://localhost:8080**: the development proxy serves the client and the API from one origin, which the session cookie needs. The dev client alone on port 3000 cannot reach the API. Other dev ports are bound to `127.0.0.1`: server 8000, MongoDB 27017, Redis 6379. `docker compose logs <service>` shows logs (add `-f docker-compose.yml -f docker-compose.dev.yml` for the dev stack). Stop with `docker compose down`.

New users: [docs/user-manual.md](docs/user-manual.md) walks from sign-up to a saved purchase.

## Test

Each package has its own tests; none needs the Docker stack.

```bash
cd packages/server && yarn && yarn test            # Jest, in-memory MongoDB
cd packages/client && yarn && yarn test            # Jest + Testing Library
cd packages/telegram-bot && yarn && yarn test      # node:test
cd packages/backup && yarn && yarn test            # node:test
```

`yarn test:coverage` in any package prints coverage ([docs/test-coverage.md](docs/test-coverage.md)); `yarn lint` runs ESLint in the server and client. After changing the GraphQL schema or the internal Telegram routes run `node packages/server/scripts/check-api-docs.js`, which fails when [docs/api-contracts.md](docs/api-contracts.md) no longer matches the code. CI (`.github/workflows/ci.yml`) runs all of this plus the client build and the Compose and nginx checks.

## Deploy

`./start.sh` (no flag) runs the production stack: only nginx is published, on ports 80 and 443, with TLS certificates from `certs/`; MongoDB and Redis are private and authenticated. First deployment, certificates, database users, migrations, Telegram secret rotation, backups and restore, upgrade and rollback are in the runbook: **[docs/deployment.md](docs/deployment.md)**. The reasoning behind the security defaults is in [docs/decisions/trust-model.md](docs/decisions/trust-model.md).

Backups: put the Google service-account key at `packages/backup/secrets/credentials.json` and set `BACKUP_ENCRYPTION_KEY`; see [packages/backup/README.md](packages/backup/README.md). Losing that key makes every backup unreadable.

## Documentation

| Document | For |
|---|---|
| [docs/user-manual.md](docs/user-manual.md) | Family members using the app |
| [docs/onboarding.md](docs/onboarding.md) | Developers: reading order, setup, conventions |
| [docs/architecture.md](docs/architecture.md) | How the pieces fit: topology, authentication, tenancy, data flows |
| [docs/api-contracts.md](docs/api-contracts.md) | Every GraphQL operation and internal route, with access rules |
| [docs/data-model.md](docs/data-model.md) | Models, indexes, family isolation |
| [docs/modules/](docs/modules/) | One page per package or server area |
| [docs/deployment.md](docs/deployment.md) | Running in production |
| [docs/security-audit.md](docs/security-audit.md), [docs/performance.md](docs/performance.md), [docs/test-coverage.md](docs/test-coverage.md) | Audit, query baseline, coverage |

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `docker compose` stops with "set MONGO_APP_USER in .env" | A required value is empty in `.env`; fill it |
| The server exits at start with "must be set to a private value" | In production the JWT secrets must be private and 32 or more characters |
| Login works but the next request is unauthenticated | The app was opened on port 3000 or another origin; use the proxy on 8080 (or the HTTPS address in production) |
| No verification or reset email | Check the `SMTP_*` values; the server logs the failure |
| The server is "unhealthy" | `/healthz` answers only when MongoDB and Redis answer; check `docker compose logs mongo redis` |
| nginx refuses to start in production | No certificate in `certs/`; add `fullchain.pem` and `privkey.pem`, or set `NGINX_ALLOW_PLAIN_HTTP=true` for local use only |

## Contributing

Work on a branch and open a pull request. Everything committed is in English, and a commit subject is `[scope] lowercase imperative phrase` with scope `server`, `client`, `backup`, `telegram-bot` or `global`. More in [docs/onboarding.md](docs/onboarding.md#conventions).

## License

See [LICENSE](LICENSE).
