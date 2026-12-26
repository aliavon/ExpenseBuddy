const mongoose = require("mongoose");
const { createServer } = require("node:http");

const yoga = require("./src/server");
const {
  handleInternalTelegramRequest,
  isTelegramInternalPath,
} = require("./src/telegram/internalHandler");
const { connectRedis } = require("./src/auth/redisClient");

const {
  APP_SERVER_PORT,
  DATABASE_URL,
  mongooseConfig,
  mongooseGlobals,
} = require("./src/config");

mongoose.set("strictQuery", mongooseGlobals.strictQuery);

mongoose.connect(DATABASE_URL, mongooseConfig).catch((e) => console.error(e));

connectRedis().catch((error) => {
  console.error("Failed to connect to Redis:", error);
});

const server = createServer((req, res) => {
  if (isTelegramInternalPath(req.url)) {
    return handleInternalTelegramRequest(req, res);
  }
  return yoga(req, res);
});

server.listen(APP_SERVER_PORT, () => {
  console.info(
    `Server is running on http://localhost:${APP_SERVER_PORT}/graphql`
  );
});
