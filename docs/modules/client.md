# client

The web app: `packages/client`. React 18 (Create React App 5), Apollo Client 3, Base Web (`baseui`) components, `react-router` 6, `i18next`. It is built into static files and served by nginx; the browser talks to the API at the relative path `/graphql`.

## Routes

All pages except the public ones sit behind `ProtectedRoute`, which sends a signed-out visitor to `/login` and a user without a family to `/family-setup`. Routes are lazy-loaded, so the first page loads only its own code. `/` goes to `/add` when signed in and to `/login` otherwise; unknown paths go to `/`.

| Path | Page | Public |
|---|---|---|
| `/login`, `/auth/login` | Sign in | yes |
| `/auth/register` | Registration | yes |
| `/auth/request-reset`, `/auth/reset/:token` | Password reset request and form | yes |
| `/auth/verify-email` | Email verification (reads `?token=`) | yes |
| `/auth/family-invitation` | Accepts a family invitation (reads `?token=`; needs a signed-in user) | yes |
| `/auth/confirm-email-change` | Email change confirmation (reads `?token=`) | yes |
| `/family-setup` | Create a family, join by code, search and request to join | no |
| `/family` | Family dashboard: info, members, join requests, profile and Telegram link | no |
| `/add` | Add purchases: manual, CSV, receipt | no |
| `/view` | Purchases by date range, edit and delete | no |
| `/income` | Family income dashboard | no |
| `/inventory` | Stock cards and table, movements, adjust, thresholds | no |
| `/shopping-lists`, `/shopping-lists/:listId` | Lists and one list | no |

## Source layout (`src/`)

| Folder | Contents |
|---|---|
| `App/` | Router and lazy page imports |
| `apollo/` | Apollo links and `tokenStore.js` (the access token, in memory only) |
| `contexts/AuthContext.js` | Current user, login, logout, refresh on load |
| `gql/` | All queries and mutations, one file per area |
| `components/` | `AddPurchasesComponent`, `ViewPurchasesComponent`, `FamilyIncome`, `Inventory`, `ShoppingList`, `family`, `profile`, `navigation`, `auth`, `form`, `data-table`, `skeleton`, `currency` |
| `pages/` | Pages of the auth, family, inventory and shopping-list areas |
| `hooks/` | Data fetching helpers, breakpoint, language, locale-aware formatting |
| `i18n/` | i18next setup and `locales/en.json`, `locales/pl.json` |
| `constants/` | Route paths, breakpoints, inventory reasons, list priorities |
| `utils/` | Formatting and `ocr.js` |

## Sessions

The access token is held in memory (`tokenStore.js`); the refresh token is an httpOnly `SameSite=Strict` cookie the script cannot read. After a reload `AuthContext` calls `refreshToken`, which uses the cookie. The Apollo link sends credentials for same-origin requests and the header `Apollo-Require-Preflight`. On start the app removes tokens an older version left in `localStorage`. A failed request on a page that needs a session sends the user to `/login`.

## Adding purchases

`/add` has three ways to fill the same table of rows, then one save:

- **Manual:** rows are typed; item names and categories come from the family's existing items.
- **CSV:** `utils/csv-parser.js` maps columns to rows (fixture in `test-fixtures/purchases.csv.js`).
- **Receipt:** a photo is read in the browser by tesseract.js with Polish language data, served from `/ocr` (copied at build time by `scripts/copy-ocr-assets.js`) and imported only when first used. `lidl-parser.js`, `biedronka-parser.js` and `auchan-parser.js` turn the recognised text into rows; their Polish keywords are constants, everything else is English.

Rows are matched to existing items by name and category (`item-matching.js`); unknown items are created first with `addItems`. If saving fails, the entered rows stay on screen. Each row can opt in to **Add to inventory**.

## Language and layout

English and Polish. The language is stored on the user (`language`) and switched in the profile; the choice is also kept in the browser for signed-out pages. Dates, numbers and money use the active locale; amounts are shown in złoty. A test fails when a key exists in one language file and not the other. Layouts adapt to phone, tablet and desktop widths (`constants/breakpoints.js`).

## Build and run

`yarn start` (CRA dev server on `APP_CLIENT_PORT`), `yarn build`, `yarn test`, `yarn test:coverage`, `yarn lint`. The dev server does not proxy `/graphql`; run the development stack (`./start.sh --dev`) and open it through the proxy at port 8080. The production image builds with Node 22 and serves the result with nginx ([root](root.md)).
