const { createServer } = require("node:http");

const HEALTH_PATH = "/healthz";
const PROBE_TIMEOUT_MS = 2000;
const SHUTDOWN_TIMEOUT_MS = 10000;
const REDIS_START_TIMEOUT_MS = 30000;
const REDIS_RETRY_DELAY_MS = 1000;

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function isHealthPath(url) {
  return typeof url === "string" && url.split("?")[0] === HEALTH_PATH;
}

// True only when both probes answer. The reason stays out of the response: the endpoint is
// public and must not tell a caller which dependency is down.
async function checkHealth({
  pingMongo,
  pingRedis,
  timeoutMs = PROBE_TIMEOUT_MS,
}) {
  try {
    await Promise.all([
      withTimeout(pingMongo(), timeoutMs, "mongo ping"),
      withTimeout(pingRedis(), timeoutMs, "redis ping"),
    ]);
    return true;
  } catch (error) {
    console.warn(`Health check failed: ${error.message}`);
    return false;
  }
}

function createHealthHandler(probes) {
  return async (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" });
      res.end();
      return;
    }
    const healthy = await checkHealth(probes);
    const body = JSON.stringify({ status: healthy ? "ok" : "unavailable" });
    res.writeHead(healthy ? 200 : 503, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(req.method === "HEAD" ? undefined : body);
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// With revocation failing closed (the production default) a server without Redis would reject
// every authenticated request, so it waits for Redis and then gives up instead of listening.
// With it failing open the server may start, and the Redis client keeps reconnecting by itself.
async function connectRedisForStart({
  connectRedis,
  failMode,
  timeoutMs,
  retryDelayMs,
}) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      await connectRedis();
      return;
    } catch (error) {
      if (failMode !== "closed") {
        console.warn(
          "Starting without Redis, token revocation is not enforced:",
          error.message
        );
        return;
      }
      if (Date.now() + retryDelayMs >= deadline) {
        throw new Error(`Redis is not reachable: ${error.message}`);
      }
      await sleep(retryDelayMs);
    }
  }
}

// Stops accepting connections, lets requests that are already running finish, then closes the
// databases. Resolves when everything is closed; rejects when the deadline passes first.
async function shutdown({
  server,
  closeMongo,
  closeRedis,
  timeoutMs = SHUTDOWN_TIMEOUT_MS,
}) {
  const drained = new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
    // keep-alive sockets with no request in flight would hold close() open
    server.closeIdleConnections?.();
  });
  await withTimeout(
    drained.then(() => Promise.all([closeMongo(), closeRedis()])),
    timeoutMs,
    "shutdown"
  );
}

function installSignalHandlers(
  stop,
  { exit = process.exit, processRef = process } = {}
) {
  let stopping = false;
  const handle = (signal) => {
    if (stopping) return;
    stopping = true;
    console.info(`${signal} received, shutting down`);
    stop().then(
      () => exit(0),
      (error) => {
        console.error("Shutdown did not finish cleanly:", error);
        exit(1);
      }
    );
  };
  processRef.on("SIGTERM", () => handle("SIGTERM"));
  processRef.on("SIGINT", () => handle("SIGINT"));
}

// Connects to the databases first and listens last, so a reply to a request means the
// databases were up. Rejects when either cannot be reached.
async function start({
  port,
  requestListener,
  connectMongo,
  closeMongo,
  connectRedis,
  closeRedis,
  failMode,
  redisStartTimeoutMs = REDIS_START_TIMEOUT_MS,
  redisRetryDelayMs = REDIS_RETRY_DELAY_MS,
  shutdownTimeoutMs = SHUTDOWN_TIMEOUT_MS,
}) {
  await connectMongo();
  await connectRedisForStart({
    connectRedis,
    failMode,
    timeoutMs: redisStartTimeoutMs,
    retryDelayMs: redisRetryDelayMs,
  });

  const server = createServer(requestListener);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, resolve);
  });

  return {
    server,
    stop: () =>
      shutdown({
        server,
        closeMongo,
        closeRedis,
        timeoutMs: shutdownTimeoutMs,
      }),
  };
}

module.exports = {
  HEALTH_PATH,
  isHealthPath,
  checkHealth,
  createHealthHandler,
  connectRedisForStart,
  shutdown,
  installSignalHandlers,
  start,
};
