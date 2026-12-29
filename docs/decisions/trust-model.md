# Trust model

Who may call what, and where production and development differ on purpose.

## Boundaries

| Boundary | Rule | Enforced by |
|---|---|---|
| Public entry | Only the client's nginx is published (80, 443). It proxies exactly `/graphql` to the server. | `packages/client/nginx/app.conf` |
| Internal Telegram API | `/internal/telegram/*` is reachable only on the compose network, never through nginx. | `location /internal/ { return 404; }`; the server port is bound to `127.0.0.1` |
| Bot to server | The bot sends a shared secret (`TELEGRAM_BOT_SECRET`, 32+ characters) in `Authorization: Bearer` or `X-Telegram-Bot-Secret`. The server compares it in constant time against the current and the previous secret. | `packages/server/src/telegram/internalAuth.js` |
| Bot user identity | A chat id is trusted only after a one-time link code, created by a signed-in user, was redeemed. Every `me/*` call is then scoped to the linked user and that user's family. | `telegram/botService.js` |
| Tenant | A family is the tenant. Every family-scoped model is read and written with a `familyId` filter; a query without one throws `TenantScopeError` unless it opts out with `skipTenantScope`. | `tenantScoped` mongoose plugin |
| Database | MongoDB and Redis require authentication. The application uses a `readWrite` user on the `server` database only; the root user is for administration. | `docker/mongo/bootstrap.sh`, `--requirepass` |

## Decisions

- **One shared secret for the bot, not per-user tokens.** The bot is a single trusted first-party process on the private network. The secret is rotated without downtime with `TELEGRAM_BOT_SECRET_PREVIOUS` (see deployment.md). A leaked secret lets a caller act as any linked Telegram user, so it must never reach the browser, logs or the nginx-published surface.
- **The internal route is blocked at nginx and not only authenticated.** A wrong secret from the internet would be rate limited, but the route has no reason to be reachable at all. Defence in depth: either layer failing alone does not expose it.
- **Roles are the only authority for family permissions** (`OWNER`, `ADMIN`, `MEMBER`). `Family.ownerId` is kept in step by `backfill-family-roles.js`.
- **Revocation fails closed in production.** When Redis cannot be read, a request with a token is rejected (`REVOCATION_FAIL_MODE=closed`). Development defaults to open so a missing Redis does not block local work.

## Intended production and development differences

| Area | Production | Development |
|---|---|---|
| `NODE_ENV` | `production` (server image) | unset |
| JWT secrets | required, 32+ characters, no placeholder; `JWT_EMAIL_SECRET` included | placeholders accepted |
| Web entry | HTTPS from `./certs`, HTTP redirects to it | plain HTTP allowed with `NGINX_ALLOW_PLAIN_HTTP=true`, proxy on port 8080 |
| GraphQL introspection and GraphiQL | off | on |
| Revocation list unreadable | request rejected | request accepted with a warning |
| Containers | server, bot and backup run as the `node` user; the client image stays root (nginx) | source bind-mounted, default user |
| Mongo and Redis ports | not published | published on `127.0.0.1` |

## Accepted risks

Recorded with their reasons in [docs/security-audit.md](../security-audit.md): MongoDB 4.2 is end of life (F10), the nginx image runs as root, and several dependency advisories need major upgrades that were deferred.
