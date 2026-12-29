# server-graphql

The GraphQL schema and its resolvers: `packages/server/src/graphQL/`. Every operation with its arguments, result and access rule is listed in [api-contracts.md](../api-contracts.md).

## Layout

| Path | Contents |
|---|---|
| `schema.js` | The whole schema as one SDL string: types, enums, inputs, `Query`, `Mutation` (24 queries and 49 mutations, no subscriptions) |
| `resolvers/index.js` | Merges the resolver groups into the yoga schema |
| `resolvers/Query/` | One file per query; `index.js` wraps each one |
| `resolvers/mutation/` | One file per mutation on purchases, items, currencies, income, users, inventory and shopping lists |
| `resolvers/auth/` | Account and family mutations: registration, login and tokens, passwords, email change, families, join requests, Telegram link |
| `resolvers/protected/` | `me` and `myFamily` |
| `resolvers/<Type>.js` | Field resolvers for `Purchase`, `FamilyIncome`, `Family`, `FamilyJoinRequest`, `User`, `IncomeType`, `InventoryStock`, `InventoryMovement`, `ShoppingList`, `ShoppingListItem` |
| `resolvers/validation/` | Joi schemas, one per operation that takes input, and the `withValidation` wrappers |
| `resolvers/error-handling/` | `withErrorHandling` and its per-operation default codes and messages |
| `resolvers/composeResolvers.js` | Composes wrappers right to left |

## How a resolver is built

`withCompose(errorArgs, joiSchema, resolver)` wraps a resolver in input validation, then in error handling. Validation failures surface as `VALIDATION_ERROR`. The error wrapper keeps an error that already has an `extensions.code`, turns a `DomainError` into a GraphQL error with its code, and wraps anything else in a generic error with the operation's default code; the original message is attached as `detailedMessage` only outside production.

Access is checked inside the resolver with the guards of [server-auth](server-auth.md). Resolvers take the family from `context.auth.user.familyId` and pass it to every query; no operation accepts a family id from the caller.

## Field resolvers and loaders

`Purchase.item`, `FamilyIncome` type, currency and contributor, `InventoryStock.item` and similar fields use the request-scoped DataLoaders from `src/loaders/`, so a list of N rows costs one query per related type. `getPurchases` attaches the item to each row itself. A `getPurchases` range matching more than 20000 rows is refused with `PURCHASE_RANGE_TOO_LARGE`. Inventory and movement queries take `pagination` (`page`, `limit`) and sort arguments.

## Adding an operation

1. Add it to `schema.js`.
2. Write the resolver, its Joi schema and an entry in `Query/index.js`, `mutation/index.js` or `auth/index.js`.
3. Add a row to the matching table in [api-contracts.md](../api-contracts.md) and run `node packages/server/scripts/check-api-docs.js`; CI fails when the two disagree.
4. Add tests next to the resolver (`__tests__`). Resolver tests use a context that matches production ([server-core](server-core.md)).
