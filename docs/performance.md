# Performance

The baseline was measured before any optimisation (FIN8-30); the before/after table below is FIN8-31. One family, scratch database `server_perf_demo` on the
compose MongoDB 4.2 replica set, real server (`node index.js`) with an in-memory Redis, requests over HTTP.

## Dataset

| Collection | Rows |
|---|---|
| Purchase | 50,000 spread over 3 years |
| Item | 2,000 |
| InventoryStock | 2,000 (400 at or below the threshold) |
| InventoryMovement | 5,000 |
| FamilyIncome | 1,000 |

Indexes are the ones the schemas declare (`syncIndexes`). The server runs with `autoIndex: false`, so a
real deployment has only the indexes something created explicitly.

## Baseline timings

20 runs per operation after one warm-up, milliseconds, one Windows laptop, Docker Desktop.

| Operation | p50 | p95 | Rows |
|---|---:|---:|---:|
| getPurchases, last 30 days | 65.8 | 86.9 | 1,404 |
| getPurchases, last 365 days | 665.0 | 732.4 | 16,778 |
| getPurchases, all 3 years | 1967.3 | 2295.1 | 50,000 |
| getIncomeStatistics, all 3 years | 29.5 | 33.5 | 1,000 |
| getFamilyIncomeRecords, page of 20, last year | 15.4 | 16.5 | 20 |
| getInventoryStocks, page of 20 | 15.8 | 27.4 | 20 |
| getInventoryStocks, low stock only, page of 20 | 28.1 | 31.7 | 20 |
| getInventoryMovements, last year, page of 20 | 15.2 | 17.3 | 20 |
| populateShoppingListFromLowStock (400 lines) | 1391.6 | 1959.7 | 400 |

## Baseline explain (executionStats)

| Query | Plan | Index | Docs examined | Returned | ms |
|---|---|---|---:|---:|---:|
| getPurchases, 30 days | FETCH > IXSCAN | date_1 | 1,404 | 1,404 | 3 |
| getPurchases, 365 days | FETCH > IXSCAN | date_1 | 16,778 | 16,778 | 26 |
| getPurchases, 3 years | FETCH > IXSCAN | familyId_1 | 50,000 | 50,000 | 50 |
| getIncomeStatistics ($match + $group) | FETCH > IXSCAN | familyId_1 | 1,000 | 1,000 | 1 |
| getFamilyIncomeRecords, page | LIMIT > FETCH > IXSCAN | date_1 | 20 | 20 | 0 |
| getInventoryStocks, page | SORT > FETCH > IXSCAN | familyId_1 | 2,000 | 20 | 6 |
| getInventoryStocks, low stock | SORT > FETCH > IXSCAN | familyId_1 | 2,000 | 20 | 5 |
| getInventoryMovements, page | LIMIT > FETCH > IXSCAN | createdAt_1 | 20 | 20 | 0 |
| populate: listLowStock | FETCH > IXSCAN | familyId_1 | 2,000 | 400 | 3 |

## Baseline observations

- No query is a COLLSCAN. The slow operations are not slow in MongoDB: `getPurchases` over 3 years
  takes 50 ms in the database and about 2 s end to end, so the time goes to building and serialising
  50,000 documents and resolving `item` for each one.
- `getPurchases` has no pagination or filters (only `from` and `to`), and there is no server-side
  purchase statistics query; the client computes totals from the full list.
- `populateShoppingListFromLowStock` runs one `Item` lookup, one line lookup and one insert per low-stock
  item inside a transaction, which is why 400 lines take about 1.4 s.
- The planner prefers the single-field `date_1` and `familyId_1` indexes over the compound
  `{familyId, date}` indexes, so the purchase and income queries examine documents of other families.
  With one family this is invisible; with many it is not.
- `getInventoryStocks` sorts 2,000 documents in memory for every page: no index covers
  `{familyId, updatedAt}`.
- Index sync reports a conflict on `Family` (`inviteCode_1` declared twice with different options).

## Before and after (FIN8-31)

Same dataset and flow, p95 in milliseconds. Target: p95 under 500 ms and no COLLSCAN.

| Operation | Before p95 | After p95 | Change |
|---|---:|---:|---|
| getPurchases, last 30 days | 86.9 | 66.3 | compound index `{familyId, date}` now used; lean documents |
| getPurchases, last 365 days | 732.4 | 357.2 | lean documents, items loaded once per distinct item and attached as plain objects, resolved synchronously, redundant `date_1` index removed |
| getPurchases, all 3 years | 2295.1 | 205.6 (refused) | cap: more than 20,000 matching purchases fails with `PURCHASE_RANGE_TOO_LARGE` instead of building 50,000 rows |
| getIncomeStatistics | 33.5 | 31.9 | none needed |
| getFamilyIncomeRecords, page | 16.5 | 23.3 | redundant `date_1` removed, `{familyId, date}` used (within noise) |
| getInventoryStocks, page | 27.4 | 25.9 | new index `{familyId, updatedAt}`: no in-memory sort, 20 documents examined instead of 2,000 (the time is dominated by the HTTP round trip) |
| getInventoryStocks, low stock | 31.7 | 33.6 | same index |
| getInventoryMovements, page | 17.3 | 26.4 | none needed (within noise) |
| populateShoppingListFromLowStock | 1959.7 | 81.8 | batching: one item lookup, one line lookup and one `insertMany` / `bulkWrite` instead of three round trips per low-stock item |

Changes, by kind:

- **Indexes:** `InventoryStock {familyId, updatedAt}` added; the single-field `date` indexes on
  `Purchase` and `FamilyIncome` removed so the planner uses `{familyId, date}`. The server runs with
  `autoIndex: false`, so `ensureIndexes` (`packages/server/src/database/ensureIndexes.js`) creates the
  declared indexes at startup and drops the two redundant `date_1` indexes on existing databases.
- **Cap:** `getPurchases` refuses a range matching more than 20,000 purchases (about four times a
  family's yearly volume). It does not truncate, because the client sums the rows it receives.
- **Batching:** the shopping list population, and the item lookup of `getPurchases`.

The 365-day query is the slowest at 357 ms for 16,778 rows (about five times a real family's yearly volume);
the remaining time is GraphQL execution and JSON of that many rows, which only a smaller result (the
30-day range takes 66 ms) reduces further. Timings on a laptop vary by roughly 20% between runs.

## Reproduce

Needs Docker, Node 18+, `yarn install` in `packages/server`, and host port 27017 free.

```sh
sh e2e/phase8/perf/verify-perf.sh                      # full baseline
PERF_SCALE=0.05 PERF_RUNS=3 sh e2e/phase8/perf/verify-perf.sh   # quick smoke run
PERF_P95_LIMIT_MS=500 sh e2e/phase8/perf/verify-perf.sh         # fails on a p95 over 500 ms or a COLLSCAN
```

The script starts the compose `mongo` service as its own project with throwaway credentials, seeds
`server_perf_demo` (never the application database), prints the two tables above and tears the stack down.

## Client bundle (FIN8-32)

JavaScript fetched on a cold load of `/login`, gzipped at level 6 (`FLOW=bundle node e2e/phase8/run-flow.js` after `yarn build` in `packages/client`).

| | Raw | Gzipped |
|---|---:|---:|
| Before: one `main` chunk, every page inside | 2,458,866 | 620,303 |
| After: `main` plus the login page chunks | 1,159,175 | 298,509 |

Changes:

- Every page in `src/App/routes.jsx` is a `React.lazy` chunk behind one `Suspense`; the shell, auth context
  and Apollo stay in `main`.
- The OCR engine is no longer a jsDelivr script tag on every page. `tesseract.js` (npm) is imported
  on first use by `src/utils/ocr.js`, and its worker, WebAssembly core and Polish data are copied to
  `/ocr` on our own origin by `scripts/copy-ocr-assets.js` (before `yarn start` and `yarn build`).
  The CSP lost `https://cdn.jsdelivr.net` and `https://tessdata.projectnaptha.com`.
- The "before" row does not count `tesseract.min.js`, which the old page also pulled from the CDN.

Check: `FLOW=ocr node e2e/phase8/run-flow.js` uploads a rendered Biedronka receipt in headless Chromium with
the production CSP enforced and expects the three lines to be recognised, no request to another host and no
CSP violation.
