# server-core

Entry point, configuration, process lifecycle and request hardening of `packages/server`. The API surface is in [api-contracts.md](../api-contracts.md); the other server areas are [server-auth](server-auth.md), [server-graphql](server-graphql.md), [server-services](server-services.md), [server-database](server-database.md) and [server-telegram](server-telegram.md).

## Files

| File | Role |
|---|---|
| `index.js` | Connects to MongoDB and Redis, creates indexes, builds the HTTP server with three branches (`/healthz`, `/internal/telegram/*`, everything else to graphql-yoga) and installs signal handlers |
| `src/config/index.js` | Reads environment settings on every call, so a changed variable needs no module reload: CORS origins, query depth, rate limits, cookie flag, proxy trust, system administrator emails, ports, database URL |
| `src/server/index.js` | The yoga instance: schema, resolvers, context builder, plugins `useHardening` and `useRefreshCookie` |
| `src/server/security.js` | CORS decision per request, query-depth rule, introspection block in production, client address |
| `src/server/lifecycle.js` | `/healthz`, ordered start-up and graceful shutdown |
| `src/logger/index.js` | pino; pretty output and `debug` level outside production, JSON and `info` in production |
| `src/loaders/` | Request-scoped DataLoaders for items, income types, users and currencies |
| `src/utils/` | `DomainError`, HTML escaping for emails, invite-code generator, search-term escaping |
| `src/constants/` | Error codes, sort order, income and inventory enums |
| `scripts/` | Migrations and backfills ([deployment.md](../deployment.md#migrations-and-backfills)) and `check-api-docs.js` |
| `test-support/fake-redis.js` | In-memory Redis used by the auth lifecycle tests |

## Start-up and shutdown

`start()` in `lifecycle.js` connects MongoDB first, then waits for Redis, and only then listens, so an answered request means both databases were up. With `REVOCATION_FAIL_MODE=closed` the server waits for Redis and gives up if it never answers; with `open` it may start and the Redis client keeps reconnecting. On `SIGTERM` or `SIGINT` the server stops accepting connections, closes idle keep-alive sockets, lets running requests finish, closes the databases, and rejects if 10 seconds pass first.

## Hardening

- CORS: only listed origins, with credentials ([api-contracts.md](../api-contracts.md#graphql-conventions)).
- Query depth limit (`GRAPHQL_MAX_DEPTH`, default 10) counted through fragments, introspection fields excluded.
- Introspection refused in production.
- The client address comes from the socket, or from the last `X-Forwarded-For` entry only when `TRUST_PROXY=true`.
- Error responses carry codes, not stack traces.

## Commands

Run in `packages/server`: `yarn start` (nodemon, development), `yarn start:prod` (`node index.js`, used by the production image), `yarn lint`, `yarn test`, `yarn test:coverage`. Tests run against an in-memory MongoDB replica set (mongodb-memory-server); `jest.setup.js` applies the same Mongoose settings as production.
