const { createBot } = require("./src/bot");
const { createApiClient } = require("./src/apiClient");
const { readConfig, assertConfig } = require("./src/config");

async function main() {
  const config = assertConfig(readConfig());
  const api = createApiClient({
    apiBaseUrl: config.apiBaseUrl,
    secret: config.secret,
    timeoutMs: config.requestTimeoutMs,
  });
  const bot = createBot({ token: config.token, api });

  const stop = async () => {
    await bot.stop();
    process.exit(0);
  };

  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  console.info(`Telegram bot starting, API ${config.apiBaseUrl}`);
  await bot.start({ drop_pending_updates: true });
}

main().catch((error) => {
  console.error("Telegram bot failed to start:", error.message);
  process.exit(1);
});
