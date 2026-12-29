# Data model

MongoDB 4.2 (single-node replica set `rs0`), accessed through Mongoose 6. The models live in `packages/server/src/database/schemas/`. Redis holds only short-lived state (see the end of this file).

```mermaid
erDiagram
  Family ||--o{ User : "has members (User.familyId)"
  User ||--o{ Family : "owns (Family.ownerId)"
  Currency ||--o{ Family : "default currency"
  Family ||--o{ FamilyJoinRequest : receives
  User ||--o{ FamilyJoinRequest : sends
  Family ||--o{ Item : has
  Item ||--o{ Purchase : "bought as"
  Family ||--o{ FamilyIncome : has
  IncomeType ||--o{ FamilyIncome : classifies
  Currency ||--o{ FamilyIncome : "paid in"
  User ||--o{ FamilyIncome : "contributes (contributorId)"
  Item ||--o| InventoryStock : "stock of"
  Item ||--o{ InventoryMovement : "ledger of"
  Family ||--o{ ShoppingList : has
  ShoppingList ||--o{ ShoppingListItem : contains
  Item ||--o{ ShoppingListItem : "refers to"
```

## Tenancy

A family is the tenant. Every model except `User`, `Family`, `FamilyJoinRequest`, `Currency` and `ShoppingListItem` carries a required `familyId` and the `tenantScoped` plugin (`database/plugins/tenantScoped.js`). The plugin makes a query without a `familyId` filter throw `TenantScopeError`; this covers find, update, delete, count and aggregate (whose first stage must be a `$match` on `familyId`). A deliberate cross-family call passes the option `skipTenantScope: true`; a few services (purchase, inventory, shopping list), the currency deletion check and the migration scripts do this. `ShoppingListItem` is reached only through its list, which is family-scoped.

## Models

Timestamps (`createdAt`, `updatedAt`) exist on models marked "timestamps".

### User (timestamps)

| Field | Type | Notes |
|---|---|---|
| `firstName`, `lastName` | String, required | `middleName` optional |
| `email` | String, required | unique, lowercase |
| `password` | String, required | bcrypt hash (`BCRYPT_ROUNDS`, default 12); minimum 8 characters before hashing; never selected by default; also hashed when set through an update |
| `isEmailVerified` | Boolean | false until the verification link is used |
| `tokenVersion` | Number | bumped to invalidate older tokens |
| `mustResetPassword` | Boolean | when true, login and token refresh are refused until the password is reset |
| `emailVerificationToken/Expires`, `passwordResetToken/Expires` | String, Date | never selected by default; reset tokens are single use |
| `familyId` | ObjectId → Family | null while the user has no family |
| `roleInFamily` | `OWNER` / `ADMIN` / `MEMBER` | default `MEMBER`; the authority for family permissions; written together with `familyId` on every membership change |
| `language` | `en` / `pl` | the interface language, default `en` |
| `isActive`, `lastLoginAt` | Boolean, Date | |
| `telegramChatId` | String | unique when set; `telegramUsername`, `telegramLinkedAt` accompany it |

Indexes: `email`; `{email, familyId}`; `{familyId, roleInFamily}`.

### Family (timestamps)

`name` (required, 100 characters at most), `description` (500), `ownerId` → User (display and the "cannot join your own family" rule only), `currency` → Currency (required), `timezone` (default `UTC`), `inviteCode` (unique when set) with `inviteCodeExpires`, `isActive`. An invite code is valid only while unexpired and the family is active. Indexes: `ownerId`; `{isActive, createdAt}`.

### FamilyJoinRequest (timestamps)

`userId`, `familyId`, `ownerId`, `status` (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`), `message`, `requestedAt`, `respondedAt`, `responseMessage`, `isActive`. A partial unique index on `{userId, familyId, status}` for `PENDING` allows one open request per user and family.

### Currency

`name` and `code` (both unique), `symbol`, `isActive`. Global, not per family; only a system administrator changes it.

### Item

`familyId`, `name`, `category` (default empty). Unique on `{familyId, name}`.

### Purchase

`familyId`, `createdByUserId`, `itemId` → Item, `quantity`, `unit`, `price`, `discount` (default 0), `date`, `note`. Indexes: `{familyId, date}`; `{familyId, createdByUserId}`. One `getPurchases` call returns at most 20000 purchases.

### IncomeType

`familyId`, `name`, `description`. Unique on `{familyId, name}`. A type used by a record cannot be deleted (`INCOME_TYPE_IN_USE`).

### FamilyIncome

`familyId`, `date`, `amount` (not negative), `typeId` → IncomeType, `contributorId` → User, `currencyId` → Currency, `periodicity` (`ONE_TIME`, `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`; default `ONE_TIME`), `note`. Indexes: `{familyId, date}`; `{familyId, contributorId}`.

### InventoryStock (timestamps)

`familyId`, `itemId`, `currentQuantity` (default 0), `unit`, `minThreshold` (default 0), `lastAdjustedByUserId`. One row per item and family (unique `{familyId, itemId}`). An item is low on stock when `currentQuantity` is at or below `minThreshold`.

### InventoryMovement

The ledger behind the stock. `familyId`, `itemId`, `delta`, `resultingQuantity`, `reason` (`PURCHASE`, `MANUAL_ADJUST`, `CONSUMPTION`, `LIST_CHECKOUT`, `INITIAL`), optional `purchaseId`, `shoppingListId`, `shoppingListItemId`, `createdByUserId`, `note`. A unique partial index on `{purchaseId, reason}` makes applying a purchase to inventory idempotent. Index `{familyId, createdAt}` and `{familyId, itemId, createdAt}`. Stock changes and movements are written in one MongoDB transaction (`database/withTransaction.js`), which is why the database runs as a replica set.

### ShoppingList (timestamps)

`familyId`, `name`, `createdByUserId`, `isArchived`. An archived list refuses edits.

### ShoppingListItem

`shoppingListId`, `itemId` (null for free text), `nameSnapshot`, `quantity`, `unit`, `priority` (`LOW`, `MEDIUM`, `HIGH`), `note`, `checked`, `source` (`MANUAL`, `LOW_STOCK`). Checking a line off adds its quantity to stock through a `LIST_CHECKOUT` movement. A batch of lines is applied all or nothing.

## Indexes

The server runs with `autoIndex` off. `database/ensureIndexes.js` creates the declared indexes at start-up and drops the two single-field `date` indexes that the compound `{familyId, date}` indexes replace. A model whose index conflicts is logged and skipped; it does not stop the server.

## Redis keys

| Key | Holds | Lifetime |
|---|---|---|
| `blacklist:<token>` | a revoked access or refresh token | until the token would expire |
| `telegram_link:token:<token>` | the pending Telegram link for a token | `TELEGRAM_LINK_TTL_SECONDS` (default 600) |
| `telegram_link:user:<userId>` | the token a user currently has open | same |
| `rl:<scope>:addr:<digest>`, `rl:<scope>:email:<digest>` | rate-limit counters | `RATE_LIMIT_WINDOW_SECONDS` (default 900) |
