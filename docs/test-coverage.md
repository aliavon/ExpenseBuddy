# Test coverage

Measured on 2026-12-30, on the code handed over at the end of Phase 8. The list of gaps below was taken on 2026-12-28. Every number below comes from the package's own
`test:coverage` script. `e2e/phase8/checks/37-coverage.sh` runs all four and keeps each full report in a folder
(`COVERAGE_OUT`, default a temporary one). No threshold gate was added; the server's own gate (80 % global in
`packages/server/jest.config.js`) was already there and passes.

## Summary

| Package | Command (run in the package folder) | Tests | Statements | Branches | Functions | Lines |
|---|---|---:|---:|---:|---:|---:|
| server | `yarn test:coverage` (`jest --coverage`) | 2250 in 165 suites | 95.64 % | 87.65 % | 95.34 % | 95.65 % |
| client | `yarn test:coverage` (`jest --coverage`) | 960 in 89 suites | 73.84 % | 69.35 % | 59.63 % | 74.13 % |
| telegram-bot | `yarn test:coverage` (`node --test --experimental-test-coverage`) | 112 | not reported | 87.21 % | 94.44 % | 94.76 % |
| backup | `yarn test:coverage` (`node --test --experimental-test-coverage`) | 114 | not reported | 91.13 % | 97.06 % | 97.59 % |

Node's built-in coverage (Node 22 in the images, 24 on the machine that took these numbers) reports lines, branches
and functions, not statements; for the bot and backup the line figure stands in for statements. It needs no new
dependency. The backup figures move by a few tenths between runs (97.6 to 97.8 % lines) because some of its tests
depend on timing. The server and client use jest's own coverage, also without a new dependency.

## Known gaps: modules below 50 % statement coverage

The 50 % cut-off only decides what is listed here; it is not an acceptance bar.

### server (4 of 208 files)

| Module | Statements | Note |
|---|---:|---|
| `graphQL/resolvers/InventoryMovement.js` | 8.8 % | field resolvers of the movement type |
| `graphQL/resolvers/ShoppingListItem.js` | 22.2 % | field resolvers of a list line |
| `graphQL/resolvers/InventoryStock.js` | 23.1 % | field resolvers of a stock row |
| `graphQL/resolvers/ShoppingList.js` | 26.7 % | field resolvers of a list |

These are the type (field) resolvers of the inventory and shopping-list schema; the services behind them are tested
separately.

### client (33 of 132 files)

No logic, only re-exports (listed so the table is complete): `components/AddPurchasesComponent/utils/index.js`,
`components/Inventory/index.js`, `components/ShoppingList/index.js`, `components/family/index.js`,
`components/profile/index.js`, `components/skeleton/index.js`, `constants/index.js`, `icons/index.js`
(all 0 %).

Not tested at all (0 %):

| Module | Note |
|---|---|
| `App/index.jsx`, `App/routes.jsx` | application shell and route table |
| `serviceWorker.js` | create-react-app boilerplate |
| `components/FamilyIncome/FamilyIncomeTable.js`, `FamilyIncome/index.js` | income table |
| `components/FamilyIncome/charts/IncomeByContributorChart.js`, `IncomeByTypeChart.js`, `IncomeStatisticsCards.js` | income charts |
| `hooks/index.js` | hooks barrel with a few local helpers |
| `icons/eye.jsx`, `icons/pencil.jsx`, `icons/tag.jsx` | SVG components |

Tested only in part (below 50 %):

| Module | Statements |
|---|---:|
| `components/ViewPurchasesComponent/EditItemCategoryModal.js` | 4.0 % |
| `components/ViewPurchasesComponent/edit-purchase.js` | 4.8 % |
| `utils/ocr.js` | 16.7 % (the OCR itself runs only in the browser flow `FLOW=ocr` of `e2e/phase8/run-flow.js`) |
| `components/AddPurchasesComponent/use-populate-categories.js` | 22.2 % |
| `components/profile/UserProfile.js` | 28.4 % |
| `components/ShoppingList/AddShoppingListItemModal.js` | 32.2 % |
| `components/ShoppingList/DeleteShoppingListDialog.js` | 37.5 % |
| `components/ShoppingList/CreateShoppingListModal.js` | 38.1 % |
| `components/AddPurchasesComponent/preloader.js` | 40.0 % |
| `components/ShoppingList/DeleteShoppingListLineDialog.js` | 42.9 % |
| `pages/family/FamilySetupPage.js` | 43.8 % |
| `components/AddPurchasesComponent/index.js` | 44.2 % |
| `components/FamilyIncome/IncomeForm.js` | 46.4 % |

The shopping list, family income and purchase-editing screens carry most of the client gap.

### telegram-bot and backup

No module is below 50 %. The lowest are `telegram-bot/src/privateChatOnly.js` (83.3 % lines), `format.js` (84.2 %)
and `config.js` (86.4 %); in backup `GoogleDriveManager.js` (92.6 %).
