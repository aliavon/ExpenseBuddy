const mongoose = require("mongoose");

const yoga = require("./src/server");
const { ensureIndexes } = require("./src/database/ensureIndexes");
const {
  handleInternalTelegramRequest,
  isTelegramInternalPath,
} = require("./src/telegram/internalHandler");
const {
  connectRedis,
  disconnectRedis,
  getReadyClient,
} = require("./src/auth/redisClient");
const { revocationFailMode } = require("./src/auth/authConfig");
const {
  isHealthPath,
  createHealthHandler,
  installSignalHandlers,
  start,
} = require("./src/server/lifecycle");

const {
  APP_SERVER_PORT,
  DATABASE_URL,
  mongooseConfig,
  mongooseGlobals,
} = require("./src/config");

mongoose.set("strictQuery", mongooseGlobals.strictQuery);

const healthHandler = createHealthHandler({
  pingMongo: async () => {
    if (mongoose.connection.readyState !== 1) throw new Error("mongo is not connected");
    await mongoose.connection.db.admin().ping();
  },
  pingRedis: async () => (await getReadyClient()).ping(),
});

const requestListener = (req, res) => {
  if (isHealthPath(req.url)) {
    return healthHandler(req, res);
  }
  if (isTelegramInternalPath(req.url)) {
    return handleInternalTelegramRequest(req, res);
  }
  return yoga(req, res);
};

start({
  port: APP_SERVER_PORT,
  requestListener,
  connectMongo: async () => {
    await mongoose.connect(DATABASE_URL, mongooseConfig);
    await ensureIndexes();
  },
  closeMongo: () => mongoose.disconnect(),
  connectRedis,
  closeRedis: disconnectRedis,
  failMode: revocationFailMode,
}).then(
  ({ stop }) => {
    installSignalHandlers(stop);
    console.info(
      `Server is running on http://localhost:${APP_SERVER_PORT}/graphql`
    );
  },
  (error) => {
    console.error("Server failed to start:", error);
    process.exit(1);
  }
);
