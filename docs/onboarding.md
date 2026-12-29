# Onboarding

Where to start reading and how to get a working copy. The root [README](../README.md) covers running the app; this page covers the code.

## What the system is

A family finance tracker. Members of a family record purchases (by hand, from CSV, or from a photo of a Lidl, Biedronka or Auchan receipt), family income, a household inventory and shopping lists. A Telegram bot shows summaries and adds purchases from chat. A backup worker dumps MongoDB to Google Drive. Amounts are shown in złoty; the interface is English or Polish.

## Reading order

1. [architecture.md](architecture.md): the four packages, how a request flows, authentication, tenancy.
2. [data-model.md](data-model.md): the models and how a family's data is kept apart.
3. [api-contracts.md](api-contracts.md): every GraphQL operation and internal route, who may call it.
4. The module doc of the package you will touch: [server-core](modules/server-core.md), [server-auth](modules/server-auth.md), [server-graphql](modules/server-graphql.md), [server-services](modules/server-services.md), [server-database](modules/server-database.md), [server-telegram](modules/server-telegram.md), [client](modules/client.md), [telegram-bot](modules/telegram-bot.md), [backup](modules/backup.md), [root](modules/root.md).
5. [deployment.md](deployment.md) and [decisions/trust-model.md](decisions/trust-model.md) before touching Compose, nginx or secrets.
6. [user-manual.md](user-manual.md) to see the product as a family member does.

## Local setup

Requirements: Docker with Compose, Node 22 (the images use it), Yarn 1.

```bash
cp .env.example .env     # fill in the required values, see the README
./start.sh --dev         # builds and starts the development stack; open http://localhost:8080
```

Run the tests of one package without Docker:

```bash
cd packages/server && yarn && yarn test        # in-memory MongoDB, no services needed
cd packages/client && yarn && yarn test
cd packages/telegram-bot && yarn && yarn test
cd packages/backup && yarn && yarn test
```

CI runs the same commands plus lint, the client build and the Compose and nginx checks.

## Conventions

- JavaScript only, no TypeScript; Yarn as the package manager.
- Everything committed is in English. The exceptions are end-user Polish text and strings a parser must match literally, such as Polish receipt wording.
- A commit subject is `[scope] lowercase imperative phrase` with scope `server`, `client`, `backup`, `telegram-bot` or `global`.
- A change to the GraphQL schema or the internal Telegram routes updates [api-contracts.md](api-contracts.md); `node packages/server/scripts/check-api-docs.js` fails otherwise.
- A family-scoped query always filters by `familyId`; the `tenantScoped` plugin throws when it does not.
- New user-visible text goes into both `en.json` and `pl.json`; a test fails when one is missing.

## Other documents

[performance.md](performance.md) (query baseline and indexes), [test-coverage.md](test-coverage.md), [security-audit.md](security-audit.md), [phase5-demo.md](phase5-demo.md), [phase6-demo.md](phase6-demo.md).
