# Phase 5 demo: shopping list to stock on a replica set

Browser run on the dev stack (`docker-compose.dev.yml`, MongoDB as single-node replica set `rs0`), driven with playwright-cli. Seeded user: a verified owner of one family with one item, Milk (stock 2 L, min threshold 5).
Evidence: `.ai/verify/playwright-stand/INV5-08R/` (screenshots `01`-`08`, trace in `.playwright-cli/traces/`, state log `state.log`, replayable flow in `e2e/phase5/` (`check-off-flow.js`, `verify-flow.sh`, `seed-demo.js`)).

## Steps and observed values

| # | Step | Observed |
|---|---|---|
| 1 | Open Inventory | Milk, Dairy, qty 2, unit L, min 5, status "Low stock" (`01-inventory-before.png`) |
| 2 | Shopping lists, New list "Browser run" | list page opens, empty |
| 3 | Fill from low stock, Populate | line "Milk, 3 L, MEDIUM", toast "List updated from low stock" (`02-list-populated.png`) |
| 4 | Tick the line | stock 2 -> 5; movement `LIST_CHECKOUT delta 3` (`03`, `04`) |
| 5 | Inventory, Movements for Milk | latest entry "delta 3 -> 5, LIST_CHECKOUT" (`06-movements-after-check.png`) |
| 6 | Untick the line | stock 5 -> 2; movement `LIST_CHECKOUT delta -3` (`07-line-unchecked.png`) |
| 7 | Archive the list (GraphQL `updateShoppingList` from the page; the UI had no archive control at the time of this run, it has one on the list page now) | `isArchived: true` |
| 8 | Tick the line of the archived list | toast "Shopping list is archived"; stock stays 2, no new movement (`08-archived-edit-rejected.png`) |

Ledger after the run, from MongoDB: `LIST_CHECKOUT` deltas `[3, -3, 3, -3]` (the first pair comes from the API-level run described below).

## Replay

`e2e/phase5/verify-flow.sh` replays steps 1-8 in a fresh browser and then checks MongoDB: stock back at 2, last two `LIST_CHECKOUT` deltas are `+N` and `-N`. Result of the recorded run: `before 2, afterCheck 5, afterUncheck 2, archived error shown, afterArchivedAttempt 2`.

## API-level run on the same stack

A script logged in over GraphQL and ran the same sequence, adding a repeated `checked: true`: stock 2 -> 5 -> 5 (second call changes nothing) -> 2, deltas `[3, -3]`, edit of the archived list rejected with code `SHOPPING_LIST_ARCHIVED`.

## Found while running it

- The first compose healthcheck never initiated the replica set: the 4.2 shell returns `{ok: 0, code: 94}` from `rs.status()` before initiation instead of throwing. Fixed in `docker-compose.yml` and `docker-compose.dev.yml`; the node is healthy about 10 s after start.
- Archived-list rejection showed the toast twice for one click; fixed later, a client test now expects one message.
- The browser console shows React "unknown prop" warnings from baseui; unrelated to this work.

## Not covered

- Concurrent check-offs from two clients (the transaction write-conflict path).
- Backup and restore on the replica set.
- A client change: none was made, the GraphQL contract is unchanged.
- Production deployment and conversion of an existing standalone volume; take a backup of the Mongo volume before the first start with the new compose files.
- Unit mismatch between a line and its stock in the browser; covered by unit tests only.
