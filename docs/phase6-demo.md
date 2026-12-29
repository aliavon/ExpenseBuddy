# Phase 6 demo: Polish and English UI at phone, tablet and desktop widths

Replayable browser check in `e2e/phase6/`: `seed-demo.js` (one verified owner, family, purchase 12 345.50, income, low-stock Milk), `language-flow.js` (the scenario), `run-flow.js` (starts headless Chromium as a child process and saves screenshots), `verify-flow.sh` (entry point; exit code 0 means every assertion held).

## Scenario

1. Sign in in English, open the profile drawer, switch to Polski.
2. Remove the local `language` key and reload: the UI is Polish again, so the choice came from the server.
3. Purchases page shows `Suma: 12 345,50 zł`.
4. For each of 375, 768 and 1280 px, open add purchases, view purchases, income, inventory and shopping lists; assert no horizontal page scroll (measured with the global `overflow-x: hidden` rule disabled) and save a screenshot.
5. At 375 px the navigation is hidden; the hamburger opens the drawer, choosing "Zapasy" navigates to `/inventory` and closes it.
6. Switch back to English from the profile; purchases page shows `Sum: 12,345.50 zł`; repeat step 4 in English.

Screenshots: `e2e/phase6/screenshots/<language>-<width>-<page>.png` (30 files).

## Replay

```
docker exec <server> node /tmp/seed-demo.js     # once, after copying the file to /tmp (a new file in /home/app restarts the dev server)
BASE_URL=http://localhost:3000 sh e2e/phase6/verify-flow.sh
```

## Found while building it

- Switching language while signed in was undone at once by the effect in `AuthContext` that applies the saved language (it re-ran and re-applied the old server value before the new one was saved). It now keeps `setLanguage` in a ref; regression test in `AuthContext.test.js` fails on the old code.
- The income dashboard grid took the width of its widest child, so the filters overflowed an inner container at 375 px; the grid column is now `minmax(0, 1fr)`.

## Not covered

Server and Telegram bot message language, real devices, screen readers, languages other than en and pl. The flow has not been run against the Docker stack in this environment (Docker is not running here); it was dry-run against a browser-level GraphQL mock, which exercised every selector, the language round trip and the screenshot matrix (30 screenshots, no overflow).
