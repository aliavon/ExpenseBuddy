# Architecture

ExpenseBuddy is a family finance tracker: members of a family record purchases, income, a household inventory and shopping lists. It is a monorepo of four deployables in `packages/`, run together by Docker Compose.

```mermaid
graph LR
  Browser -->|"HTTPS: / and /graphql"| Nginx["client container (nginx + React build)"]
  Nginx -->|"/graphql"| Server["server (graphql-yoga)"]
  Bot["telegram-bot (grammy)"] -->|"POST /internal/telegram/*, shared secret"| Server
  Telegram["Telegram API"] <--> Bot
  Server --> Mongo[("MongoDB 4.2, replica set rs0")]
  Server --> Redis[("Redis 7")]
  Server -->|SMTP| Mail["mail provider"]
  Backup["backup worker"] --> Mongo
  Backup -->|"encrypted dumps"| Drive["Google Drive"]
```

| Package | Role | Docs |
|---|---|---|
| `packages/server` | GraphQL API, auth, business rules, internal API for the bot | [server-core](modules/server-core.md), [server-auth](modules/server-auth.md), [server-graphql](modules/server-graphql.md), [server-services](modules/server-services.md), [server-database](modules/server-database.md), [server-telegram](modules/server-telegram.md) |
| `packages/client` | React single-page app, Polish and English | [client](modules/client.md) |
| `packages/telegram-bot` | Telegram chat front end | [telegram-bot](modules/telegram-bot.md) |
| `packages/backup` | Scheduled encrypted MongoDB dumps to Google Drive, restore tools | [backup](modules/backup.md) |
| repo root | Compose files, nginx, start script, CI | [root](modules/root.md), [deployment.md](deployment.md) |

## Runtime topology

Compose runs six services on one network, `app_network`: `expense-buddy-client` (nginx, the only service published to the host, on ports 80 and 443), `server`, `expense-buddy-telegram-bot`, `mongo`, `redis` and `expense-buddy-backup`. The server port is published on `127.0.0.1` only, for host-side probes; MongoDB and Redis are not published in production. `docker-compose.dev.yml` is an override that mounts sources, runs the dev client and publishes the database ports on the loopback address.

Start-up order follows health checks: MongoDB and Redis become healthy, then the server (it connects to both before it listens, and answers `/healthz` only when both answer a ping), then the client and the bot. On `SIGTERM` the server stops accepting connections, lets running requests finish, then closes the databases; Compose gives it 15 seconds.

MongoDB runs as a single-node replica set with authentication, because inventory changes use multi-document transactions. Redis has a password and an append-only file.

## One origin

The browser talks to one origin. nginx serves the React build and proxies the exact path `/graphql` to the server. Every other path serves the app shell, except `/internal/` and `/healthz`, which nginx answers with 404. This keeps the refresh cookie `SameSite=Strict` and makes CORS unnecessary in production. Details: [root](modules/root.md).

## Authentication

1. `login` returns an access token (about one hour) in the response body and sets the refresh token (seven days) as an httpOnly `SameSite=Strict` cookie scoped to `/graphql`.
2. The client keeps the access token in memory only and sends it as `Authorization: Bearer`. After a reload it calls `refreshToken`, which uses the cookie and issues a new pair.
3. The server verifies the token signature and type, then asks Redis whether the token was revoked (`logout`, password reset, email change blacklist tokens until they would expire). With `REVOCATION_FAIL_MODE=closed`, the production default, an unreachable Redis rejects the request instead of accepting it.
4. Secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_EMAIL_SECRET`) must be private values of at least 32 characters in production; the server refuses to start otherwise.

Login, registration and password reset are rate limited per address and per email through counters in Redis.

## Tenancy and roles

A family is the tenant. Resolvers read the family from the signed-in user, never from an argument, and every family-scoped model refuses a query that does not filter by `familyId` (`tenantScoped` plugin). Roles are `OWNER`, `ADMIN` and `MEMBER`, stored on the user next to `familyId`. See [data-model.md](data-model.md) and [api-contracts.md](api-contracts.md#roles).

## Request flow

1. nginx forwards `POST /graphql` to graphql-yoga.
2. Validation rules reject queries deeper than `GRAPHQL_MAX_DEPTH` and, in production, introspection.
3. The context builder verifies the token and loads the user, the family and the permissions; it also creates the request-scoped DataLoaders.
4. A resolver is wrapped by input validation (Joi) and error handling. It checks access with a guard (`requireAuth`, `requireFamily`, a role check), then calls a service or the models.
5. Errors leave as GraphQL errors with `extensions.code`; unexpected errors are masked.

Business rules that span several models live in `src/services/`: purchases (`purchaseService`), inventory (`inventoryService`) and shopping lists (`shoppingListService`). They throw `DomainError` with a code the API returns unchanged. The Telegram internal API calls the same services, so a purchase made in chat behaves like one made in the web app, including its effect on inventory.

## Main data flows

**Purchases.** The client sends `addPurchases` with one or many rows, entered by hand, parsed from a CSV file, or read from a receipt photo. Receipt OCR runs in the browser (tesseract.js loaded on demand); the parsers for Lidl, Biedronka and Auchan receipts are client code. The server creates missing items by name and category, stores the purchases and can apply them to inventory (`applyPurchaseToInventory`), once per purchase.

**Inventory and shopping lists.** Stock per item changes only through the inventory service, which writes a movement row with a reason in the same transaction. A shopping list can be filled from items at or below their threshold (`populateShoppingListFromLowStock`); checking a line off adds it to stock.

**Telegram.** The user asks for a link in the web app, opens the deep link, and confirms in the chat. The bot then calls `/internal/telegram/*` with the shared secret and the chat id; the server maps the chat to the linked user. Details: [server-telegram](modules/server-telegram.md), [telegram-bot](modules/telegram-bot.md).

**Backups.** The worker exports every collection, encrypts the payload with AES-256-GCM, uploads it to Drive under the hash of the data (an unchanged database uploads nothing) and thins old backups by a tiered retention policy. Details: [backup](modules/backup.md).

## Security posture

The decisions behind these defaults are in [decisions/trust-model.md](decisions/trust-model.md) and the audit in [security-audit.md](security-audit.md). In short: TLS and security headers at nginx, private databases, authenticated MongoDB and Redis, secret-protected internal API that nginx never forwards, fail-closed token revocation, single-use reset tokens, and escaped user text in emails.

## Performance and tests

Query hotspots and the indexes added for them: [performance.md](performance.md). Test layout and coverage: [test-coverage.md](test-coverage.md). CI runs tests, lint, compose and nginx checks for every package.
