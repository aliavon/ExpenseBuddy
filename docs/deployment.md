# Deployment runbook

How to run ExpenseBuddy in production with Docker Compose: first deployment, configuration, certificates, database users, migrations, Telegram secret rotation, backups, upgrades and rollback. The trust model behind these choices is in [decisions/trust-model.md](decisions/trust-model.md).

The stack (`docker-compose.yml`): `expense-buddy-client` (nginx, ports 80 and 443), `server` (GraphQL API, loopback port only), `expense-buddy-telegram-bot`, `mongo` (MongoDB 4.2, replica set `rs0`), `redis`, `expense-buddy-backup`. `docker-compose.dev.yml` is a development override and is not used in production.

## Requirements

- A Linux host with Docker Engine and the Compose v2 plugin (`docker compose`).
- `openssl` and `git`.
- Ports 80 and 443 free and reachable.
- A DNS name for the host and a real certificate for it. A self-signed one is enough to prove the stack works.

## First deployment from a clean host

Run everything from the repository root.

**1. Get the code.**

```bash
git clone <repository-url> expensebuddy
cd expensebuddy
```

**2. Create `.env` and fill the secrets.** The commands below generate every required secret. The values stay on the host and are never committed (`.env` is git-ignored).

```bash
cp .env.example .env
set_var() { sed -i "s|^$1=.*|$1=$2|" .env; }
set_var MONGO_ROOT_PASSWORD "$(openssl rand -hex 24)"
set_var MONGO_APP_PASSWORD "$(openssl rand -hex 24)"
set_var MONGO_KEYFILE_SECRET "$(openssl rand -hex 48)"
set_var REDIS_PASSWORD "$(openssl rand -hex 24)"
set_var JWT_ACCESS_SECRET "$(openssl rand -hex 32)"
set_var JWT_REFRESH_SECRET "$(openssl rand -hex 32)"
set_var JWT_EMAIL_SECRET "$(openssl rand -hex 32)"
set_var BACKUP_ENCRYPTION_KEY "$(openssl rand -hex 32)"
set_var CLIENT_URL "https://app.example.com"
```

Then edit `.env` by hand: `CLIENT_URL` (the public address users type), the `SMTP_*` and `FROM_EMAIL` values of your mail provider, `SYSTEM_ADMIN_EMAILS`, and `TRUST_PROXY` if a proxy sits in front of nginx. Keep a copy of `BACKUP_ENCRYPTION_KEY` outside the host: without it every backup is unreadable.

**3. Provide a certificate.** nginx serves HTTPS from `./certs/fullchain.pem` and `./certs/privkey.pem` (or the folder named by `TLS_CERT_DIR`). For a real certificate copy your CA's chain and key there. To start with a self-signed one:

```bash
mkdir -p certs
openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
  -keyout certs/privkey.pem -out certs/fullchain.pem \
  -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

With no certificate nginx refuses to start, on purpose. `NGINX_ALLOW_PLAIN_HTTP=true` serves plain HTTP for local use; never set it in production.

**4. Start the stack.**

```bash
docker compose up -d --build
```

Mongo creates the replica set, the root user and the application user on its own first start; the server, bot and backup wait for it.

**5. Check it.**

The first start builds four images and takes several minutes. Wait for the server, then check:

```bash
until [ "$(docker inspect -f '{{.State.Health.Status}}' expense-buddy-server)" = healthy ]; do sleep 3; done
docker compose ps                       # mongo, redis and server show "healthy"
curl -ksS -o /dev/null -w '%{http_code}\n' https://localhost/            # 200
curl -sS -o /dev/null -w '%{http_code} %{redirect_url}\n' http://localhost/   # 301 https://localhost/
curl -ksS https://localhost/graphql -H 'Content-Type: application/json' -d '{"query":"{ __typename }"}'
```

The last call answers `{"data":{"__typename":"Query"}}`. `curl -k` is needed only because the certificate is self-signed.

The first user to register creates an account, then a family. Addresses in `SYSTEM_ADMIN_EMAILS` may manage global currencies.

Two services are allowed to be idle on a first start: the bot exits until `TELEGRAM_BOT_TOKEN` and `TELEGRAM_BOT_SECRET` are set (it restarts itself once they are), and the backup worker exits until `BACKUP_ENCRYPTION_KEY` and the Drive credentials exist (see Backups).

## Environment variables

`.env.example` is the reference. "Required" means compose or the server refuses to start without it.

### Required

| Variable | What it does, and what breaks without it |
|---|---|
| `MONGO_ROOT_USER` | Mongo administrator name. Compose refuses to start when it is empty. Letters, digits and `. _ ~ -` only. |
| `MONGO_ROOT_PASSWORD` | Its password. Same rules. Used by the bootstrap only, never by an application service. |
| `MONGO_APP_USER` | Application user with `readWrite` on the `server` database, used by the server and backup. Compose refuses to start when empty. |
| `MONGO_APP_PASSWORD` | Its password. Same character rules, because it is placed in a connection URI. |
| `MONGO_KEYFILE_SECRET` | Shared secret of the replica set members (letters, digits, `+ / =`; `openssl rand -hex 48`). The mongo container exits with a message when it is missing or malformed. |
| `REDIS_PASSWORD` | Redis password, also used in the server's connection URL. Compose refuses to start when empty. Without Redis the server cannot revoke tokens. |
| `JWT_ACCESS_SECRET` | Signs access tokens. In production the server refuses to start when it is missing, shorter than 32 characters or still the placeholder. |
| `JWT_REFRESH_SECRET` | Signs refresh tokens. Same rules. |
| `JWT_EMAIL_SECRET` | Signs email verification, reset and invitation tokens. Same rules. |
| `CLIENT_URL` | Public address of the web app. Used in e-mailed links and as the default allowed browser origin. A wrong value breaks every link in mails and CORS. |

### Web entry and ports

| Variable | Description |
|---|---|
| `NGINX_ALLOW_PLAIN_HTTP` | `false` (default) requires certificates and serves HTTPS; `true` serves plain HTTP. Local use only. |
| `TLS_CERT_DIR` | Host folder holding `fullchain.pem` and `privkey.pem`. Default `./certs`. |
| `APP_SERVER_PORT` | Port the server listens on inside the network; also bound on `127.0.0.1` of the host. Default 8000. Compose needs it. |
| `APP_CLIENT_PORT` | Port of the development client. Not used by the production stack. |
| `DATABASE_PORT` | Mongo port inside the network. Default 27017. Compose needs it. |
| `API_HOST` | Address the server binds to. Keep `0.0.0.0` inside Docker. |
| `MACHINE_IP` | Host address printed by `start.sh` and used in development hints. Not read by the services. |
| `REACT_APP_GRAPHQL_URL` | GraphQL URL baked into the client for `yarn start` outside Docker. Unset in production: the page's own `/graphql` is used. |

### Mail and application

| Variable | Description |
|---|---|
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | Mail server for verification, reset and invitation e-mails. Wrong values do not stop the server, but every operation that sends a mail (registration, verification, reset, invitation) fails with an error. The host defaults to `smtp.gmail.com`. |
| `FROM_EMAIL` | Sender address of those mails. |
| `APP_NAME` | Name used in mail subjects and bodies. |
| `SYSTEM_ADMIN_EMAILS` | Comma-separated addresses allowed to create, update and delete global currencies. Empty means nobody. |
| `DEFAULT_CURRENCY_CODE` | Currency of a new family when its creator names none. Default `PLN`; the first active currency by code when none matches. |

### Sessions and tokens (optional)

| Variable | Description |
|---|---|
| `JWT_ACCESS_EXPIRY` | Access token lifetime. Default `1h`. |
| `JWT_REFRESH_EXPIRY` | Refresh token lifetime. Default `7d`. |
| `JWT_INVITATION_EXPIRY` | Family invitation lifetime. Default `24h`. |
| `JWT_VERIFICATION_EXPIRY` | E-mail verification and reset link lifetime. Default `24h`. |
| `BCRYPT_ROUNDS` | Password hashing cost. Default 12. |
| `COOKIE_SECURE` | `true` or `false` forces the Secure flag of the refresh cookie. Unset: Secure when the request came over HTTPS. Forcing `true` while serving HTTP makes login fail silently. |
| `REVOCATION_FAIL_MODE` | `closed` rejects requests while Redis is unreadable, `open` accepts them with a warning. Unset: `closed` in production. |

### API hardening (optional)

| Variable | Description |
|---|---|
| `CORS_ORIGIN` | Comma-separated browser origins allowed to call the API. Unset: only `CLIENT_URL`. |
| `GRAPHQL_MAX_DEPTH` | Deepest query nesting allowed. Default 10. |
| `TRUST_PROXY` | `true` only behind a proxy that appends the client address to `X-Forwarded-For`. With the bundled nginx alone leave it unset; setting it wrongly lets clients spoof their address and dodge the rate limits. |
| `RATE_LIMIT_WINDOW_SECONDS` | Rate-limit window. Default 900. |
| `RATE_LIMIT_LOGIN_PER_ADDRESS`, `RATE_LIMIT_LOGIN_PER_EMAIL` | Failed logins per window. Default 10 and 10. |
| `RATE_LIMIT_REGISTER_PER_ADDRESS`, `RATE_LIMIT_REGISTER_PER_EMAIL` | Registrations per window. Default 10 and 3. |
| `RATE_LIMIT_RESET_PER_ADDRESS`, `RATE_LIMIT_RESET_PER_EMAIL` | Password reset requests per window. Default 10 and 3. |

### Telegram bot (optional)

| Variable | Description |
|---|---|
| `TELEGRAM_BOT_USERNAME` | Bot name (letters, digits, underscore) used to build the link shown to users. Unset or invalid: the server cannot build the link. |
| `TELEGRAM_BOT_TOKEN` | Token from BotFather. Read by the bot only. The bot exits without it. |
| `TELEGRAM_BOT_SECRET` | Shared secret between bot and server, 32+ characters. Without it the internal API answers 503 and the bot exits. |
| `TELEGRAM_BOT_SECRET_PREVIOUS` | The old secret, accepted by the server during a rotation. |
| `RATE_LIMIT_TELEGRAM_AUTH_PER_ADDRESS` | Wrong secrets one address may send per window before it gets 429. Default 10. |
| `TELEGRAM_LINK_TTL_SECONDS` | Lifetime of a link code. Default 600. |
| `TELEGRAM_API_BASE_URL` | Server address the bot calls. Compose sets it to the server service; change it only outside Docker. |

### Backups

| Variable | Description |
|---|---|
| `BACKUP_ENCRYPTION_KEY` | 64 hex characters. The worker exits at startup without it. Losing it makes every backup unreadable. |
| `BACKUP_SCHEDULE` | Cron expression. Empty means every five minutes. |
| `BACKUP_DRIVE_FOLDER`, `BACKUP_DRIVE_FOLDER_ID` | Drive folder name (default `backups`) or id; the id wins. The folder must exist and be shared with the service account. |
| `BACKUP_RETENTION` | Empty or `on` thins old backups after each upload; `off` keeps everything. |

### Migrations

| Variable | Description |
|---|---|
| `MIGRATION_CHECKPOINT_DIR` | Where `auth-migration.js` writes rollback checkpoints. Default `scripts/checkpoints` inside the server image. |

Set by compose, not by you: `DATABASE_HOST` (Mongo URI of the application user) and `REDIS_URL`. The password of the application user lives in `MONGO_APP_PASSWORD`; do not repeat it elsewhere.

## Mongo and Redis users

Nothing to do by hand on a first start. `docker/mongo/bootstrap.sh` runs on every mongo start: it initiates the replica set, creates the root user (first start only) and creates or updates the application user. Consequences:

- **Application password change:** edit `MONGO_APP_PASSWORD`, then `docker compose up -d mongo server expense-buddy-backup`. The bootstrap updates the user and the services reconnect with the new value.
- **Root password change:** the bootstrap does not change an existing root user. Change it inside Mongo (`db.changeUserPassword`) first, then edit `MONGO_ROOT_PASSWORD`; otherwise the bootstrap cannot authenticate.
- **Keyfile secret change:** the keyfile is rewritten on start; restart `mongo` and then the services.
- Redis takes `REDIS_PASSWORD` from the command line on every start; change it and `docker compose up -d redis server`.
- Mongo and Redis publish no ports in production. For an administrator shell: `docker compose exec mongo mongo -u "$MONGO_ROOT_USER" -p --authenticationDatabase admin`.

## Migrations and backfills

All scripts are in `packages/server/scripts` and run inside the server container, with the application user of `DATABASE_HOST`: `docker compose exec server node scripts/<name>.js`. Take a backup first (see Backups). A fresh database needs none of them.

Order for a database created before families and roles existed:

1. `migrate.js`: turns the legacy per-purchase name and category into items, one per family and name.
2. `type-update.js`: repairs purchases whose `itemId` was stored as a string.
3. `auth-migration.js`: adds the authentication fields to legacy users. It writes rollback checkpoints to `MIGRATION_CHECKPOINT_DIR`; copy that folder out of the container afterwards.

Then the backfills. These are dry runs that only report; add `--apply` to change data:

```bash
docker compose exec server node scripts/backfill-family-ids.js            # report
docker compose exec server node scripts/backfill-family-ids.js --apply
docker compose exec server node scripts/backfill-family-roles.js
docker compose exec server node scripts/backfill-family-roles.js --apply
docker compose exec server node scripts/revoke-legacy-passwords.js
docker compose exec server node scripts/revoke-legacy-passwords.js --apply
```

`backfill-family-ids.js` gives every family-scoped row a `familyId`. `backfill-family-roles.js` makes roles agree with the family owner and gives members without a role `MEMBER`; it never changes an existing role. `revoke-legacy-passwords.js` locks accounts that still have the shared password the old `auth-migration.js` assigned and forces a reset. All are idempotent.

Before the first start of a version that requires a verified email at sign-in, mark the existing users verified, or they cannot sign in until they reset their password:

```bash
docker compose exec server node scripts/backfill-email-verified.js            # report
docker compose exec server node scripts/backfill-email-verified.js --apply
```

`backfill-email-verified.js` sets `isEmailVerified` on users that lack it, except users flagged `mustResetPassword`: the reset link verifies them. It is idempotent. New registrations are not affected; they verify through the emailed link.

Indexes: the server runs with automatic index building off. On start it creates the schema indexes and drops known redundant ones (`src/database/ensureIndexes.js`), so no manual step is needed after an upgrade.

## TLS certificates

The client container mounts `TLS_CERT_DIR` (default `./certs`) read-only at `/etc/nginx/certs` and expects `fullchain.pem` (certificate plus intermediates) and `privkey.pem`. After replacing the files run `docker compose restart expense-buddy-client`; nginx reads them at start. If either file is missing nginx exits with an error unless `NGINX_ALLOW_PLAIN_HTTP=true`. Renewal is the host's job (for example a certbot hook that copies the files and restarts the client).

## Telegram secret rotation

The server accepts the current and the previous secret, so the bot is never locked out.

1. Generate a new value: `openssl rand -hex 32`.
2. In `.env` move the current `TELEGRAM_BOT_SECRET` value into `TELEGRAM_BOT_SECRET_PREVIOUS` and put the new value in `TELEGRAM_BOT_SECRET`.
3. `docker compose up -d server expense-buddy-telegram-bot`. The server now accepts both; the bot sends the new one.
4. Check `docker compose logs --tail 50 expense-buddy-telegram-bot` for no 401 errors and send the bot a command.
5. Remove `TELEGRAM_BOT_SECRET_PREVIOUS` from `.env` and run `docker compose up -d server`. The old secret stops working.

If the secret may have leaked, leave `TELEGRAM_BOT_SECRET_PREVIOUS` empty in step 2: the old secret stops working at once and the bot is down until step 3 finishes. The BotFather token is rotated in Telegram and `TELEGRAM_BOT_TOKEN`; restart the bot.

## Backups and restore

`expense-buddy-backup` dumps the database on `BACKUP_SCHEDULE`, encrypts it with AES-256-GCM and uploads it to the Google Drive folder named by `BACKUP_DRIVE_FOLDER`. Old backups are thinned by the retention policy. Before the first run:

1. Put the service-account key at `packages/backup/secrets/credentials.json` (mounted read-only).
2. Share the Drive folder with that service account.
3. Make `packages/backup/safety-dumps` writable by uid 1000 (`chown 1000 packages/backup/safety-dumps`): the container runs as the `node` user.

Restore, run inside the container:

```bash
docker compose exec expense-buddy-backup node list-backups.js
docker compose exec expense-buddy-backup node restore.js <file-name> --dry-run
docker compose exec expense-buddy-backup node restore.js <file-name> --yes
```

`--yes` replaces every collection after writing an encrypted safety dump to `safety-dumps/`. Stop the server first (`docker compose stop server expense-buddy-telegram-bot`) so nothing writes during the restore, and start it afterwards. Details: [packages/backup/README.md](../packages/backup/README.md) and [packages/backup/RETENTION.md](../packages/backup/RETENTION.md).

## Upgrade and rollback

Upgrade:

1. Check that a recent backup exists (`node list-backups.js`).
2. Note the running version: `git rev-parse HEAD`.
3. `git fetch && git checkout <tag-or-commit>`.
4. Read the diff of `.env.example` and add any new variables to `.env`.
5. `docker compose up -d --build`. Compose recreates only the changed services; the server waits up to 15 seconds for requests in flight before it stops.
6. Run any migration named in the release notes, then the checks of the first deployment, step 5.

Rollback:

1. `git checkout <previous-commit>` and `docker compose up -d --build`.
2. Data migrations are not reversed by this. If a release changed data and the old code cannot read it, restore the backup taken in step 1 (see above) after stopping the server. `auth-migration.js` is the only script with checkpoints.
3. Volumes `mongo` and `redis` survive `docker compose down`; `docker compose down -v` deletes the data. Never use `-v` in production.

## Known limits

- MongoDB 4.2 is end of life; the upgrade path is tracked in [security-audit.md](security-audit.md) (F10).
- `getPurchases` returns at most 20,000 rows per call.
- Server, bot and backup run as the unprivileged `node` user; the client image runs nginx as root.
