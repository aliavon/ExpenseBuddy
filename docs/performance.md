# Performance baseline

Measured before any optimisation (FIN8-30). One family, scratch database `server_perf_demo` on the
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

## Timings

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

## Explain (executionStats)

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

## Observations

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

## Reproduce

Needs Docker, Node 18+, `yarn install` in `packages/server`, and host port 27017 free.

```sh
sh e2e/phase8/perf/verify-perf.sh                      # full baseline
PERF_SCALE=0.05 PERF_RUNS=3 sh e2e/phase8/perf/verify-perf.sh   # quick smoke run
```

The script starts the compose `mongo` service as its own project with throwaway credentials, seeds
`server_perf_demo` (never the application database), prints the two tables above and tears the stack down.
