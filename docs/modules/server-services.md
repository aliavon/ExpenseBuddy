# server-services

Business rules that touch several models, in `packages/server/src/services/`. Resolvers and the Telegram internal API call these, so a purchase made in the web app and one made in the bot behave the same.

## purchaseService

`createPurchases(family, user, rows)` inserts purchases for a family. Each row names an item by id; the caller resolves items first (the web app's `addItems`, the bot's `me/create-item`, which finds an item by name and category before creating one). Used by the `addPurchases` mutation and by `me/create-purchase`.

## inventoryService

Stock lives in `InventoryStock` and every change is written as an `InventoryMovement` in the same MongoDB transaction (`withTransaction`).

| Function | Behaviour |
|---|---|
| `upsertStockForFamily` | Creates or edits the stock row of an item: unit, threshold and, on creation, an `INITIAL` movement |
| `adjustQuantity` | Adds a signed delta (`MANUAL_ADJUST` or `CONSUMPTION`); a result below zero is refused with `INVENTORY_NEGATIVE_QUANTITY` |
| `applyPurchaseToInventory` | Adds a purchase's quantity to stock with reason `PURCHASE`. Idempotent: the unique `{purchaseId, reason}` index makes a second call do nothing. The purchase unit must equal the unit of an existing stock row, otherwise the call fails with `INVENTORY_UNIT_MISMATCH`; a new row takes the purchase unit |
| `applyListCheckout` | Adds the quantity of a checked-off shopping list line (`LIST_CHECKOUT`) |
| `listLowStock` | Rows whose quantity is at or below their threshold |

## shoppingListService

| Function | Behaviour |
|---|---|
| `createList`, `updateList`, `deleteList` | List CRUD; an archived list refuses edits, restoring it is an update of `isArchived` |
| `addItems`, `updateItems`, `deleteItems` | Line operations. A batch is applied all or nothing; checking a line off calls `applyListCheckout` |
| `populateFromLowStock` | Adds a line, source `LOW_STOCK` and priority `MEDIUM`, for each low-stock item not already on the list, with a quantity of the shortfall to the threshold and at least 1; with `mergeExisting` it adds that quantity to a line already on the list instead of skipping it |

## Errors

Services throw `DomainError(code, message)` with a code from `constants/errorCodes.js`; the resolver error wrapper returns it unchanged as `extensions.code`.
