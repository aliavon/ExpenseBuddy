# Security audit

Run on 2026-12-28 and 2026-12-29 for Phase 8 (FIN8-38) over the `epic/fin8` branch. Statuses: **fixed** (here, in this
task), **fixed by FIN8-nn** (a Phase 8 task that landed earlier), **accepted** (with the reason), **deferred**
(needs an operator decision: a major upgrade, a new dependency or a change of the stack).

## Scanners

| Scanner | Version | Scope | Result |
|---|---|---|---|
| gitleaks `git` | 8.22.1 | full history, 304 commits | 2 findings, both fake test values (F1); 0 after the ignore file |
| gitleaks `dir` | 8.22.1 | working tree including installed dependencies | 71 findings: 69 inside `node_modules` (F2), 2 the same fake test values (F1); 0 after the config |
| semgrep `--config=auto --severity=ERROR` | 1.174.0 (90 rules, 747 files) | whole repository | 6 findings (F3, F4); 0 after the fixes and annotations |
| `yarn audit --level high`, all dependencies and `--groups dependencies` | yarn 1.22.22 | server, client, telegram-bot, backup (each has a `yarn.lock`, so `yarn audit` stands in for `npm audit`) | see F5 to F8 |
| OWASP Top 10 walk of the GraphQL surface and the 11 internal Telegram routes | manual | `packages/server/src/graphQL`, `packages/server/src/telegram`, nginx config | see the table below |
| Default secrets and credentials in compose, Dockerfiles, `.env.example` | manual (grep and read) | `docker-compose*.yml`, four Dockerfiles, `.env.example` | F9 |

Not run: pip-audit (no Python dependencies in the repository); an image scanner such as trivy or grype (not
installed on the machine, so the base images `node:22-alpine`, `node:22-slim`, `nginx:alpine`, `mongo:4.2` and `redis:7`
were not scanned for operating-system packages); a dynamic scan or penetration test of the running stack; a TLS
configuration test of nginx (testssl or similar); a review of how the logger handles personal data.

## Findings

| ID | Source | Severity | Finding | Status |
|---|---|---|---|---|
| F1 | gitleaks | low | `generic-api-key` on `existingFamily123` (`requestJoinFamily.test.js`) and a fake JWT passed to a mocked call (`redisClient.test.js`) | accepted: test fixtures, fingerprints in `.gitleaksignore` |
| F2 | gitleaks | low | 69 hits in `node_modules` of server, client and backup (key-like constants and test keys inside third-party packages) | accepted: not repository content, ignored by `.gitleaks.toml`; their packages are covered by the yarn audit rows below |
| F3 | semgrep | low | `detected-jwt-token` on a fake token in `jwtUtils.test.js` | accepted: test value, annotated with `nosemgrep` |
| F4 | semgrep | medium | `missing-user`: the images of server, telegram-bot and backup ran as root | fixed: `USER node` in the server production stage, telegram-bot and backup (backup also creates `safety-dumps` owned by `node`; a host folder mounted there must be writable by uid 1000). Built the three images and checked that each runs as `node` and starts node |
| F4b | semgrep | medium | `missing-user`: server dev stage and client (nginx) image | accepted: the dev stage bind-mounts the source from the host; the nginx master process must bind ports 80 and 443 as root and its workers run as the `nginx` user. Both lines carry a `nosemgrep` note. Moving nginx to an unprivileged image is listed under deferred |
| F5 | manual | **high** | In production the server accepted the `your-super-secret-...` placeholders of `.env.example` and any short value as JWT secrets, and never checked `JWT_EMAIL_SECRET`; a deployment that copied the example file would sign tokens with a publicly known key | fixed: `authConfig.js` now refuses to start in production when one of the three secrets is missing, shorter than 32 characters, a development default or an `.env.example` placeholder; tests added; the rule is written into `.env.example` |
| F6 | yarn audit, server production | **high / critical** | 44 high and 12 critical advisories before (nodemailer, mongoose, joi, jws, lodash, nanoid, fast-xml-parser, ...) | fixed for most: `yarn upgrade` inside the declared ranges (mongoose 6.13.8 to 6.13.15, joi 17.13.3 to 17.13.9, jsonwebtoken 9.0.2 to 9.0.3 with jws 4.0.1, lodash 4.17.15 to 4.18.1, nodemailer 7.0.6 to 7.0.13, graphql-yoga to 5.24.6, shortid's nanoid and the AWS XML parser chain). After: 5 high, 1 critical, the rows F6a to F6c. All 2235 server tests and the lint pass on the new lockfile |
| F6a | yarn audit | critical | `mongodb` 4.17.2 under mongoose 6: SRV validation can redirect traffic | deferred: the fix is driver 7.8 (mongoose 9). Not reachable here because compose uses a plain `mongodb://` URI to the container, never `mongodb+srv://`. The upgrade also needs a newer MongoDB server (see F10) |
| F6b | yarn audit | high (4) | `nodemailer` 7.0.13: address-parser denial of service, `raw` option file read and SSRF, OAuth2 token fetch TLS validation | deferred: the fixes are in nodemailer 8 to 10 (major). The code does not pass `raw` and does not use OAuth2; the addresses it sends to come from validated profile fields. Needs the operator's approval for the major upgrade |
| F6c | yarn audit | high | `@graphql-tools/utils` 7.10.0 via `graphql-rate-limit` 3.3: prototype pollution in `mergeDeep` | deferred: the fix is a new major of `graphql-rate-limit`'s dependency; the function runs on the schema at startup, not on request data |
| F6d | yarn audit, server dev | high / critical | `nodemon` 1.19 chain (braces, cross-spawn, decode-uri-component) and `mongodb` 5.9 under `mongodb-memory-server` | accepted: development and test tools, not in the production image (`yarn install --production`). Upgrading nodemon to 3 is deferred (major) |
| F7 | yarn audit, backup | **high / critical** | 32 high and 1 critical before (node-forge via googleapis, jws, ip-address) | fixed for the high ones: lockfile refresh inside the ranges (node-forge 1.5.0, jws 4.0.1). Left: critical `mongodb` 5.9.2 (SRV validation) |
| F7a | yarn audit | critical | `mongodb` 5.9.2 in backup | deferred: driver 7.8 is a major; backup uses `mongodb://` only. Same decision as F6a |
| F8 | yarn audit, client | high / critical | 593 high and 33 critical in the production group, 592 and 33 after. Almost all sit under `react-scripts` 5.0.1 (webpack, dev server, babel, jest tooling) | accepted for the build chain: the image contains only the compiled files served by nginx; none of that code runs in production. A full `yarn upgrade` was tried and reverted: it broke eslint (a new transitive package ships an ES module that eslint 6 cannot load). Create React App is no longer developed, so the real remedy (moving to another build tool) is deferred |
| F8a | yarn audit | high | `react-router` 6.30.6 (ReDoS in `matchPath`, fixed in 7.18.3) | deferred: major upgrade of the router; `@remix-run/router` was raised to 1.23.4 here, which fixed the open-redirect XSS advisory |
| F8b | yarn audit | high | `d3-color` 2.0.0 via baseui (ReDoS, fixed in 3.1.0); `lodash-es` 4.17.21 via formik (`_.template` code injection); `ws` 7.5.10 via subscriptions-transport-ws | accepted: the code never calls `_.template`, the d3-color ReDoS needs an attacker-supplied colour string, and `ws` is not part of the browser bundle. The d3-color fix waits for a baseui upgrade (deferred) |
| F8c | yarn audit | none | telegram-bot: 0 advisories | clean |
| F9 | manual | none | Compose requires every password with `:?` and has no default; `.env.example` ships empty passwords; the Telegram bot secret must be 32+ characters or the internal API is off; the image scripts hold no credentials | clean (the placeholder JWT values are F5) |
| F10 | manual | **high** | MongoDB 4.2 (stack and compose image) is past its end of life and receives no security fixes | deferred: the upgrade needs a driver and mongoose major (F6a), a data migration and a replica-set re-test; operator decision |
| F11 | manual | medium | `searchFamilies` shows the family name, the owner's first and last name and the member count to any signed-in user, so people can find a family to join | accepted: by design, signed-in users only, at most 10 rows, search text escaped (`toLiteralPattern`) |
| F12 | manual | low | `getCurrencies` and `getFamilyIncomePeriodicityOptions` need no sign-in | accepted: public reference data |
| F13 | FIN8-36 (found by the cross-family tests) | **high** | `createPurchases` stored a purchase that pointed at another family's item (or a missing one) before checking it | fixed by FIN8-36 (checks the whole batch first) |

Left open after this task: 1 critical (F6a, F7a, one root cause in two packages) and the high rows F6b, F6c, F8a, F8b
and F10, every one with a decision or a reason above. Nothing high or critical is without a status.

## OWASP Top 10 walk

The endpoint list was taken from the schema and the resolver folders, and `docs/api-contracts.md` is checked against them
by `packages/server/scripts/check-api-docs.js`.

| Category | Result |
|---|---|
| A01 Broken access control | Family operations go through `requireFamily` (every query and mutation of purchases, income, items, inventory, shopping lists); user operations through `requireSelfOrAdmin` with a family filter; currencies through `requireSystemAdmin`; the join-request and family-search resolvers check the signed-in user inline. Every model carries the tenant plugin, which refuses a query without a family filter (`TenantScopeError`). Services compare the family of every id they are given: `services/__tests__/crossFamily.test.js` makes 13 foreign calls and checks nothing changed. The 8 Telegram `me/*` routes resolve the family from the linked chat only; `internalRoutes.integration.test.js` shows family A cannot read or write B's data. One gap found and fixed (F13) |
| A02 Cryptographic failures | Passwords hashed with bcrypt, 12 rounds (`BCRYPT_ROUNDS`); the refresh token is an `HttpOnly`, `SameSite=Strict` cookie; secrets are validated at start (F5); TLS terminates at nginx with certificates mounted from `./certs`; the Mongo and Redis passwords are mandatory in compose. TLS settings of nginx were not tested (see Not run) |
| A03 Injection | Inputs pass Joi schemas (`resolvers/validation`) before the resolvers; Mongoose runs with `strictQuery`; search text is escaped before it becomes a regular expression; the Telegram routes validate bodies with strict types and a size limit. Advisories on `mongoose` sanitizeFilter were cleared by F6 |
| A04 Insecure design | Login and registration are rate limited per address and per email; the failed-secret counter protects the internal Telegram API; GraphQL query depth is capped (`GRAPHQL_MAX_DEPTH`, 10); the purchase query refuses ranges over 20,000 rows. Mass assignment is closed by the Joi allow-lists (the user update takes only names and language) and by the resolver overriding family, role and flags on create |
| A05 Security misconfiguration | GraphiQL is off in production, resolver errors are wrapped so an unexpected one reaches the client as a generic internal error, nginx sends the security headers and a strict Content-Security-Policy (no external scripts since FIN8-32), the images and compose were hardened by FIN8-24, FIN8-25, FIN8-27 and FIN8-28. Open: containers of nginx and the dev stage still run as root (F4b); MongoDB 4.2 is end of life (F10) |
| A06 Vulnerable and outdated components | The yarn audit rows above (F6 to F8) and F10 |
| A07 Identification and authentication failures | Access tokens, refresh rotation with a Redis revocation list that fails closed in production, typed tokens, where a token of one kind is refused for every other purpose (`tokenKinds.test.js` covers the 5x5 matrix), the lifecycle test walks register to logout end to end. Login and token refresh are refused with `EMAIL_NOT_VERIFIED` until the email address is verified |
| A08 Software and data integrity failures | `yarn install --frozen-lockfile` in every image; backups are encrypted when `BACKUP_ENCRYPTION_KEY` is set and a restore decrypts, parses and validates the payload before it touches the database. No signed images or provenance checks |
| A09 Logging and monitoring failures | pino structured logs with request context, failed internal-API secrets are logged and counted. Redaction of personal data in logs was not reviewed |
| A10 Server-side request forgery | The server makes outbound calls only to the SMTP host, MongoDB, Redis and (backup) Google Drive, all configured by the operator; no endpoint fetches a URL given by a user. The nodemailer SSRF advisory (F6b) needs the `raw` option, which the code does not use |

## Re-checks after the fixes

| Check | Result |
|---|---|
| `gitleaks git .` | no leaks found |
| `gitleaks dir .` | no leaks found (findings F1 and F2 are excluded by `.gitleaksignore` and `.gitleaks.toml`) |
| `semgrep --config=auto --severity=ERROR .` | 0 findings, 90 rules, 747 files |
| `yarn audit --groups dependencies --level high` | server 5 high and 1 critical (was 44 and 12), backup 0 high and 1 critical (was 32 and 1), telegram-bot 0, client unchanged by design (F8) |
| server `yarn test` and `yarn lint` | 164 suites, 2235 tests, lint clean |
