# telegram-bot

The Telegram front end: `packages/telegram-bot`, built on grammy. It holds no database access. Everything it knows comes from the server's internal API ([server-telegram](server-telegram.md), [api-contracts.md](../api-contracts.md#internal-telegram-routes)).

## Configuration

| Variable | Meaning |
|---|---|
| `TELEGRAM_BOT_TOKEN` | Token from BotFather |
| `TELEGRAM_BOT_SECRET` | Shared secret sent to the server (the server needs the same value, at least 32 characters) |
| `TELEGRAM_API_BASE_URL` | Server address on the Compose network; the Compose file sets `http://server:<APP_SERVER_PORT>` |

The server additionally needs `TELEGRAM_BOT_USERNAME` to build link URLs.

## Behaviour

- **Private chats only.** `privateChatOnly.js` ignores groups and channels.
- **Linking.** `/start <token>` previews the link, asks the user to confirm, and calls `link/confirm`; an expired token gets a message pointing back to the app. `/start` with no token shows the home screen of a linked chat and is silent for an unlinked one.
- **Home screen.** Totals for today, this month and last month, with buttons **Add purchase**, **Summary** and **Income**.
- **Add purchase.** A guided conversation (`conversation.js`): choose the date (today, yesterday, or typed as `YYYY-MM-DD`), choose a category, choose or create an item, then send one line with quantity, unit and the total price of the line, such as `2 pcs 8` or `0.5 kg 12,9` (`parsePurchase.js`). The check screen can add a note; **Create** saves the purchase. Afterwards **Same day & category** starts the next one with the day and category kept.
- **No stale confirm.** Only a draft waiting on the check screen can be created, and the step is taken while the request runs, so a second press or an old button does nothing. Pressing the same callback twice at once is ignored (`inFlight`).
- **Sessions.** Drafts live in memory per chat (`sessionStore.js`) and expire after 30 minutes; expired sessions of chats that never return are evicted. A restart of the bot loses open drafts, not data.
- **Money.** Amounts are shown in złoty.

## Files

`bot.js` wires handlers, `apiClient.js` calls the server, `linkFlow.js` decides link steps, `conversation.js` and `parsePurchase.js` run the purchase dialog, `keyboards.js` and `format.js` build the messages, `config.js` reads and validates the environment (the process refuses to start without a token and secret).

## Run and test

`yarn start`; `yarn test` and `yarn test:coverage` use `node --test`. In development the compose override mounts `src/` into the container.
