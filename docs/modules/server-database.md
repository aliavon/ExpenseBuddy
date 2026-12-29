# server-database

Mongoose models, tenant scoping, transactions and index management: `packages/server/src/database/`. Fields, indexes and relations of every model are in [data-model.md](../data-model.md).

| Path | Role |
|---|---|
| `schemas/` | One file per model and `index.js`, which exports them all as `schemas` (also placed on the GraphQL context) |
| `modelNames.js` | Model name constants used for `ref` and `mongoose.model` |
| `plugins/tenantScoped.js` | Refuses a query without a `familyId` filter |
| `withTransaction.js` | Runs a function in a MongoDB transaction and returns its result |
| `ensureIndexes.js` | Creates the declared indexes at start-up |

## Tenant scope

`tenantScoped` adds a `pre` hook to find, update, delete, count and distinct operations and to `aggregate`. The filter must name a non-null `familyId`, directly or inside `$and`; an aggregate must start with a `$match` that does. Otherwise `TenantScopeError` is thrown. `{ skipTenantScope: true }` as a query option (an aggregate option for pipelines) opts out, and is used on purpose by the migration scripts, the currency deletion check and a few service queries; grep for it before adding one. `mongoose.set("strictQuery", true)` is applied by the server entry point and by the test setup, so a filter key the schema lacks is dropped rather than matched.

## Transactions

`withTransaction(fn)` starts a session, runs `fn(session)` inside `session.withTransaction`, and ends the session. The function may run more than once when the driver retries a transient error, so it must not have side effects outside the database. Transactions need a replica set; Compose runs MongoDB as the single-node set `rs0`, and the tests start an in-memory replica set per Jest worker (`jest.config.js` limits workers to four for memory).

## Indexes

`autoIndex` is off. `ensureIndexes()` calls `createIndexes()` for every registered model at start-up and drops the single-field `date` indexes on `Purchase` and `FamilyIncome` that the compound `{familyId, date}` indexes replace. An index that conflicts is logged and skipped. It never drops an index the schema still declares.

## Passwords

`User` hashes the password with bcrypt in a `pre("save")` hook and in update hooks (a value that already looks like a bcrypt hash is left alone). `password` is excluded from queries unless `.select("+password")` is used.

## Migrations

Scripts for databases that predate families and roles are in `packages/server/scripts/` and described in [deployment.md](../deployment.md#migrations-and-backfills). A fresh database needs none of them.
