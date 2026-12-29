# API contracts

Every interface the server exposes: the GraphQL API, the health probe and the internal Telegram routes. The operation tables are checked against the code by `node packages/server/scripts/check-api-docs.js` (see [Keeping this file true](#keeping-this-file-true)). Model fields are in [data-model.md](data-model.md); the code behind each area is in [modules/](modules/).

## Transport

| Path | Method | Served by | Reachable through nginx |
|---|---|---|---|
| `/graphql` | POST (GET and OPTIONS for CORS and simple queries) | graphql-yoga, port `APP_SERVER_PORT` (default 8000) | Yes, the exact path only |
| `/healthz` | GET, HEAD | server lifecycle handler | No: nginx answers 404, probes use the server port on the app network |
| `/internal/telegram/*` | POST | Telegram internal handler | No: nginx answers 404 for `/internal/`; the bot calls the server directly |

## GraphQL conventions

**Authentication.** A signed-in request carries `Authorization: Bearer <access token>`. The access token lives about an hour (`JWT_ACCESS_EXPIRY`) and is kept in browser memory by the client. A request with a missing, invalid, expired or revoked token runs unauthenticated; operations that need a user then fail: with code `UNAUTHENTICATED` where the resolver checks the user itself, otherwise with the operation's own generic code (for example `GET_PURCHASES_ERROR`) and a generic message. With `REVOCATION_FAIL_MODE=closed` (the production default) a request is rejected when Redis cannot be asked whether the token was revoked.

**Refresh token.** `login`, `register` and `refreshToken` set the refresh token as the `refresh_token` cookie: httpOnly, `SameSite=Strict`, path `/graphql`, `Secure` when the request came over HTTPS (`COOKIE_SECURE=true|false` overrides). In `AuthPayload` the `refreshToken` field is then `null`. `refreshToken` reads the cookie when its argument is omitted, and replaces both tokens; the old refresh token is revoked. `logout` revokes the access token and the refresh token and clears the cookie.

**Token types.** Access, refresh, verification, invitation, password-reset and email-change tokens are signed for one purpose each; a token of one type is refused where another is expected. Password-reset tokens are single use, and a reset ends every session of the user.

**Errors.** A failure is a GraphQL error with `extensions.code`; the codes are the keys of `packages/server/src/constants/errorCodes.js` (for example `VALIDATION_ERROR`, `UNAUTHENTICATED`, `FORBIDDEN`, `RATE_LIMITED`). Unexpected failures reach the client as a generic message. `RATE_LIMITED` also carries `extensions.retryAfterSeconds`.

**Limits.**

| Limit | Default | Setting |
|---|---|---|
| Query depth | 10 (`QUERY_TOO_DEEP` above it) | `GRAPHQL_MAX_DEPTH` |
| Rate-limit window | 900 s | `RATE_LIMIT_WINDOW_SECONDS` |
| `login`, failures per address and per email | 10 and 10 | `RATE_LIMIT_LOGIN_PER_ADDRESS`, `RATE_LIMIT_LOGIN_PER_EMAIL` |
| `register`, attempts per address and per email | 10 and 3 | `RATE_LIMIT_REGISTER_PER_ADDRESS`, `RATE_LIMIT_REGISTER_PER_EMAIL` |
| `requestPasswordReset` and `resetPassword`, attempts per address and per email | 10 and 3 | `RATE_LIMIT_RESET_PER_ADDRESS`, `RATE_LIMIT_RESET_PER_EMAIL` |
| Purchases matched by one `getPurchases` range | 20000 (`PURCHASE_RANGE_TOO_LARGE` above it) | code constant |

When Redis is down the rate limiter lets requests through and logs a warning. The client address is the socket address, or the last `X-Forwarded-For` entry when `TRUST_PROXY=true`.

**CORS.** Only origins in `CORS_ORIGIN` (comma separated; `CLIENT_URL` when unset) get CORS headers, with credentials. Allowed headers: `Content-Type`, `Authorization`, `Apollo-Require-Preflight`. Production nginx serves the client and the API from one origin, so it needs no CORS.

**Introspection** is refused when `NODE_ENV=production`.

## Roles

A user's family role is `OWNER`, `ADMIN` or `MEMBER` (`roleInFamily`), the single authority for family permissions.

| Permission | OWNER | ADMIN | MEMBER |
|---|---|---|---|
| View the family and its data | yes | yes | yes |
| Edit family settings | yes | yes | no |
| Invite members | yes | yes | no |
| Manage members (`createUser`, `updateUser`, `deleteUser` for others) | yes | yes | no |
| Delete the family | yes | no | no |

Operations marked "Family OWNER" in the tables below check the role itself, not the permission table. "System administrator" means the user's email is listed in `SYSTEM_ADMIN_EMAILS`.

All family data (purchases, items, income, inventory, shopping lists) is scoped to the caller's family: every query filters by the family of the signed-in user and no operation takes a `familyId` argument. "Family member" in the tables means a signed-in user who belongs to a family.

## Query

| Operation | Arguments | Returns | Access |
|---|---|---|---|
| `me` | none | `User!` | Signed in |
| `myFamily` | none | `Family!` | Signed in |
| `searchFamilies` | `searchTerm: String!` | `[FamilySearchResult!]!` | Signed in |
| `myJoinRequests` | none | `[FamilyJoinRequest!]!` | Signed in |
| `incomingJoinRequests` | none | `[FamilyJoinRequest!]!` | Family OWNER |
| `familyMembers` | none | `[User!]!` | Family OWNER |
| `getPurchases` | `from: String!, to: String!` | `[Purchase!]!` | Signed in |
| `getCategories` | none | `[String!]!` | Family member |
| `getUnits` | none | `[String!]!` | Family member |
| `getPurchasesCategorySuggestion` | `names: [String!]!` | `[PurchaseCategoryInfo!]!` | Family member |
| `getItems` | `names: [String!], category: String` | `[Item!]!` | Family member |
| `getCurrencies` | none | `[Currency!]!` | None |
| `getIncomeTypes` | none | `[IncomeType!]!` | Family member |
| `getUsers` | `search: String` | `[User!]!` | Family member |
| `getFamilyIncomePeriodicityOptions` | none | `[Option!]!` | None |
| `getFamilyIncomeRecords` | `filters: FamilyIncomeFiltersInput, pagination: PaginationInput!, sort: SortInput` | `FamilyIncomeRecordsResponse!` | Family member |
| `getIncomeStatistics` | `dateFrom: String!, dateTo: String!` | `IncomeStatistics!` | Family member |
| `getIncomeByType` | `dateFrom: String!, dateTo: String!` | `[IncomeByType!]!` | Family member |
| `getIncomeByContributor` | `dateFrom: String!, dateTo: String!` | `[IncomeByContributor!]!` | Family member |
| `getIncomeTrends` | `dateFrom: String!, dateTo: String!` | `[IncomeTrend!]!` | Family member |
| `getInventoryStocks` | `filters: InventoryStockFiltersInput, pagination: PaginationInput!, sort: SortInput` | `InventoryStocksResponse!` | Family member |
| `getInventoryMovements` | `filters: InventoryMovementsFiltersInput, pagination: PaginationInput!, sort: SortInput` | `InventoryMovementsResponse!` | Family member |
| `getShoppingLists` | none | `[ShoppingList!]!` | Family member |
| `getShoppingList` | `id: ID!` | `ShoppingList` | Family member |

## Mutation

| Operation | Arguments | Returns | Access |
|---|---|---|---|
| `register` | `input: RegisterInput!` | `RegistrationPayload!` | Public (rate limited) |
| `login` | `input: LoginInput!` | `AuthPayload!` | Public (rate limited); `EMAIL_NOT_VERIFIED` until the email is verified |
| `refreshToken` | `token: String` | `AuthPayload!` | Refresh token (argument or cookie); `EMAIL_NOT_VERIFIED` for an unverified user |
| `logout` | `refreshToken: String` | `Boolean!` | Signed in |
| `sendVerificationEmail` | `email: String!` | `Boolean!` | Public |
| `verifyEmail` | `token: String!` | `Boolean!` | Verification token |
| `requestPasswordReset` | `email: String!` | `Boolean!` | Public (rate limited) |
| `resetPassword` | `input: ResetPasswordInput!` | `Boolean!` | Reset token (rate limited) |
| `changePassword` | `input: ChangePasswordInput!` | `Boolean!` | Signed in |
| `requestEmailChange` | `input: RequestEmailChangeInput!` | `Boolean!` | Signed in |
| `confirmEmailChange` | `token: String!` | `Boolean!` | Email-change token |
| `createFamily` | `input: CreateFamilyInput!` | `Family!` | Signed in, no family |
| `updateFamily` | `input: UpdateFamilyInput!` | `Family!` | Family OWNER |
| `joinFamilyByCode` | `inviteCode: String!` | `Family!` | Signed in, no family |
| `acceptFamilyInvitation` | `token: String!` | `Family!` | Signed in, no family, with the invited email address |
| `leaveFamilyIfNotOwner` | none | `Boolean!` | Family member, not the owner |
| `inviteToFamily` | `input: InviteFamilyInput!` | `Boolean!` | Family OWNER or ADMIN |
| `requestJoinFamily` | `familyId: ID!` | `Boolean!` | Signed in, no family |
| `respondToJoinRequest` | `input: RespondToJoinRequestInput!` | `FamilyJoinRequest!` | Family OWNER |
| `removeFamilyMember` | `userId: ID!` | `Boolean!` | Family OWNER |
| `requestTelegramLink` | none | `TelegramLinkRequest!` | Signed in |
| `cancelTelegramLink` | none | `Boolean!` | Signed in |
| `unlinkTelegram` | none | `User!` | Signed in |
| `addPurchases` | `purchases: [PurchaseInput!]!` | `[Purchase!]!` | Family member |
| `updatePurchases` | `updates: [UpdatePurchaseInput!]!` | `[Purchase!]!` | Family member |
| `deletePurchases` | `ids: [ID!]!` | `[ID!]!` | Family member |
| `addItems` | `items: [ItemInput!]!` | `[Item!]!` | Family member |
| `editItemsCategory` | `names: [String!]!, newCategory: String!` | `[Item!]!` | Family member |
| `createCurrencies` | `currencies: [CurrencyInput!]!` | `[Currency!]!` | System administrator |
| `updateCurrencies` | `updates: [UpdateCurrencyInput!]!` | `[Currency!]!` | System administrator |
| `deleteCurrencies` | `ids: [ID!]!` | `[ID!]!` | System administrator |
| `createIncomeTypes` | `incomeTypes: [IncomeTypeInput!]!` | `[IncomeType!]!` | Family member |
| `updateIncomeTypes` | `updates: [UpdateIncomeTypeInput!]!` | `[IncomeType!]!` | Family member |
| `deleteIncomeTypes` | `ids: [ID!]!` | `[ID!]!` | Family member |
| `createUser` | `user: UserInput!` | `User!` | Family OWNER or ADMIN |
| `updateUser` | `user: UpdateUserInput!` | `User!` | Self, or OWNER or ADMIN |
| `deleteUser` | `id: ID!` | `ID!` | Self, or OWNER or ADMIN |
| `createFamilyIncomes` | `familyIncomes: [FamilyIncomeInput!]!` | `[FamilyIncome!]!` | Family member |
| `updateFamilyIncomes` | `updates: [UpdateFamilyIncomeInput!]!` | `[FamilyIncome!]!` | Family member |
| `deleteFamilyIncomes` | `ids: [ID!]!` | `[ID!]!` | Family member |
| `upsertInventoryStock` | `input: UpsertInventoryStockInput!` | `InventoryStock!` | Family member |
| `adjustInventoryQuantity` | `input: AdjustInventoryQuantityInput!` | `InventoryStock!` | Family member |
| `createShoppingList` | `input: CreateShoppingListInput!` | `ShoppingList!` | Family member |
| `updateShoppingList` | `input: UpdateShoppingListInput!` | `ShoppingList!` | Family member |
| `deleteShoppingList` | `id: ID!` | `Boolean!` | Family member |
| `addShoppingListItems` | `items: [AddShoppingListItemInput!]!` | `[ShoppingListItem!]!` | Family member |
| `updateShoppingListItems` | `updates: [UpdateShoppingListItemInput!]!` | `[ShoppingListItem!]!` | Family member |
| `deleteShoppingListItems` | `ids: [ID!]!` | `Boolean!` | Family member |
| `populateShoppingListFromLowStock` | `input: PopulateShoppingListFromLowStockInput!` | `ShoppingList!` | Family member |
| `applyPurchaseToInventory` | `purchaseId: ID!` | `InventoryStock!` | Family member |

## Health probe

`GET /healthz` answers `200 {"status":"ok"}` when both MongoDB and Redis answer a ping within the probe timeout, and `503 {"status":"unavailable"}` otherwise. The body never says which dependency failed. Other methods get `405`. The Docker health checks use this path.

## Internal Telegram routes

Called only by the Telegram bot, always `POST` with a JSON body of at most 4096 bytes. Every request must carry the shared secret as `Authorization: Bearer <secret>` or `X-Telegram-Bot-Secret: <secret>`; the server accepts `TELEGRAM_BOT_SECRET` and, during a rotation, `TELEGRAM_BOT_SECRET_PREVIOUS` (each at least 32 characters). Bodies are validated with Joi: types are not coerced and unknown keys are dropped.

Success is `200 {"ok": true, "data": ...}`. Failure is `{"ok": false, "error": {"code", "message"}}` with status 400 (invalid body), 401 (wrong secret), 404 (unknown route), 405 (not POST), 413 (body too large), 429 (too many wrong secrets from one address, with `Retry-After`; limit `RATE_LIMIT_TELEGRAM_AUTH_PER_ADDRESS`), 500, or 503 when no secret is configured.

| Route | Body | Purpose |
|---|---|---|
| `/internal/telegram/link/preview` | `token` | Returns the display name and expiry of the user a link token belongs to, before the chat confirms |
| `/internal/telegram/link/confirm` | `token`, `chatId`, `username` (optional) | Links the chat to the user who created the token |
| `/internal/telegram/link/reject` | `token` | Discards a link token |
| `/internal/telegram/me/home` | `chatId` | Totals for today, this month and last month, plus whether the user has a family |
| `/internal/telegram/me/summary` | `chatId` | Recent purchases and the top categories of the family |
| `/internal/telegram/me/income` | `chatId` | Family income totals for this month and last month |
| `/internal/telegram/me/categories` | `chatId`, `page` (optional) | One page of purchase categories |
| `/internal/telegram/me/items` | `chatId`, `category`, `page` (optional) | One page of items in a category |
| `/internal/telegram/me/units` | `chatId` | Measurement units |
| `/internal/telegram/me/create-item` | `chatId`, `name`, `category` | Finds or creates an item |
| `/internal/telegram/me/create-purchase` | `chatId`, `itemId`, `quantity`, `unit`, `price`, `date` (`YYYY-MM-DD`), `note` (optional) | Creates a purchase through the shared purchase service and applies it to inventory |

A link token is 20 to 64 URL-safe characters and lives `TELEGRAM_LINK_TTL_SECONDS` (default 600, allowed 60 to 3600). The user creates it with the `requestTelegramLink` mutation, which returns a `https://t.me/<TELEGRAM_BOT_USERNAME>?start=<token>` deep link.

## Keeping this file true

`node packages/server/scripts/check-api-docs.js` builds the GraphQL schema, reads the internal route table, and compares both with the tables in this file. It fails when the code has an operation or route that is not listed here, or when this file lists one the code does not have. Run it after changing `schema.js` or `ROUTES`.
