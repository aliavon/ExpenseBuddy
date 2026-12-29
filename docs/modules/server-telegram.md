# server-telegram

The server side of the Telegram integration: account linking and the internal API the bot calls. Code: `packages/server/src/telegram/`. The routes and their bodies are in [api-contracts.md](../api-contracts.md#internal-telegram-routes); the bot itself is [telegram-bot](telegram-bot.md).

| File | Role |
|---|---|
| `internalHandler.js` | The route table `ROUTES`, request reading (4096-byte limit), authorization, validation, dispatch, response format |
| `internalAuth.js` | Compares the presented secret with `TELEGRAM_BOT_SECRET` and `TELEGRAM_BOT_SECRET_PREVIOUS` in constant time, trying every configured secret |
| `schemas.js` | One Joi schema per route; no type coercion, unknown keys dropped, real calendar dates only |
| `linkService.js` | Creates, previews, confirms, rejects and cancels link tokens; links and unlinks a chat |
| `botService.js` | Home, summary, income, categories, items, units, create item, create purchase for a linked chat |
| `actor.js` | Maps a chat id to an active user and their family |
| `dateRanges.js` | Today, yesterday, this month and last month in the family's time zone |
| `constants.js` | Token pattern, TTL limits, Redis key prefixes, `INTERNAL_PATH_PREFIX` |
| `errors.js` | `TelegramLinkError` with an HTTP status and a code |

## Linking

1. The signed-in user calls `requestTelegramLink`. The server stores a random 32-byte token in Redis (`telegram_link:token:<token>`, and `telegram_link:user:<userId>` so a user has one open token), and returns the deep link `https://t.me/<TELEGRAM_BOT_USERNAME>?start=<token>` and the expiry. Without `TELEGRAM_BOT_USERNAME` and a secret of at least 32 characters, linking is reported as not configured.
2. The user opens the link; the bot calls `link/preview`, shows who the link belongs to, and asks for confirmation.
3. On confirm the bot calls `link/confirm` with the chat id. The server writes `telegramChatId`, `telegramUsername` and `telegramLinkedAt` on the user and deletes the token. `link/reject`, `cancelTelegramLink` and expiry discard it. `unlinkTelegram` clears the three fields.

A chat id belongs to one user (unique index). Only users who are active get an actor; a user without a family can see the home screen but not purchases.

## Security

- Nginx never forwards `/internal/`; the bot reaches the server on the Compose network.
- Wrong secrets are counted per address; past `RATE_LIMIT_TELEGRAM_AUTH_PER_ADDRESS` in the window the address gets 429 with `Retry-After`.
- Secret rotation: set the new value as `TELEGRAM_BOT_SECRET` and the old one as `TELEGRAM_BOT_SECRET_PREVIOUS`, restart the bot with the new value, then drop the old one ([deployment.md](../deployment.md#telegram-secret-rotation)).
- `me/create-purchase` goes through `purchaseService` and `inventoryService`, so the same rules as in the web app apply.
