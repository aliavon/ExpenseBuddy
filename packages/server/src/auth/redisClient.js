const redis = require("redis");
const { getTokenTTL } = require("./jwtUtils");

let redisClient = null;
let connecting = null;
let lastConnectFailure = 0;

const RECONNECT_COOLDOWN_MS = 5000;
const CONNECT_WAIT_MS = 1000;

class RedisUnavailableError extends Error {
  constructor(message = "Redis is unavailable") {
    super(message);
    this.name = "RedisUnavailableError";
  }
}

/**
 * Initialize Redis connection
 */
async function connectRedis() {
  if (redisClient) {
    return redisClient;
  }

  const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";

  const client = redis.createClient({
    url: redisUrl,
    socket: {
      connectTimeout: 5000,
      // node-redis 5 reads reconnectStrategy (retries so far -> delay in ms);
      // the v3 options retry_strategy and lazyConnect are ignored
      reconnectStrategy: (retries) => Math.min(retries * 100, 3000),
    },
  });
  redisClient = client;

  client.on("error", (err) => {
    console.error("Redis Client Error:", err);
  });

  client.on("connect", () => {
    console.log("Redis Client connected");
  });

  client.on("ready", () => {
    console.log("Redis Client ready");
  });

  client.on("end", () => {
    console.log("Redis Client disconnected");
  });

  try {
    await client.connect();
    return client;
  } catch (error) {
    console.error("Failed to connect to Redis:", error);
    // a client that never connected must not stay as the singleton
    if (redisClient === client) {
      redisClient = null;
    }
    lastConnectFailure = Date.now();
    throw error;
  }
}

/**
 * Client that is connected right now. With no client, a connection is started
 * (at most one at a time, not more often than the cooldown) and waited for a
 * short time; a client that is reconnecting by itself is not waited for.
 * Throws RedisUnavailableError when Redis cannot be reached.
 */
async function getReadyClient() {
  if (redisClient && redisClient.isReady) {
    return redisClient;
  }

  if (
    !redisClient &&
    !connecting &&
    Date.now() - lastConnectFailure >= RECONNECT_COOLDOWN_MS
  ) {
    connecting = connectRedis()
      .catch(() => {})
      .finally(() => {
        connecting = null;
      });
  }

  if (connecting) {
    let timer;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(resolve, CONNECT_WAIT_MS);
      timer.unref?.();
    });
    await Promise.race([connecting, timeout]);
    clearTimeout(timer);
  }

  if (redisClient && redisClient.isReady) {
    return redisClient;
  }
  throw new RedisUnavailableError();
}

/**
 * Get Redis client instance
 */
function getRedisClient() {
  if (!redisClient) {
    throw new Error("Redis client not initialized. Call connectRedis() first.");
  }
  return redisClient;
}

/**
 * Add token to blacklist with TTL auto-cleanup
 */
async function blacklistToken(token, reason = "logout") {
  try {
    const client = await getReadyClient();

    // Get token TTL for Redis expiry
    const ttl = getTokenTTL(token);

    if (ttl <= 0) {
      // Token already expired, no need to blacklist
      return true;
    }

    const key = `blacklist:${token}`;
    const value = JSON.stringify({
      reason,
      blacklistedAt: new Date().toISOString(),
    });

    // Set with TTL - Redis will auto-delete when token expires
    await client.setEx(key, ttl, value);

    console.log(`Token blacklisted for ${ttl}s, reason: ${reason}`);
    return true;
  } catch (error) {
    console.error("Error blacklisting token:", error);
    throw new Error(`Failed to blacklist token: ${error.message}`);
  }
}

/**
 * Check if token is blacklisted. Throws RedisUnavailableError when the
 * blacklist cannot be consulted: whether to accept the token then is the
 * caller's policy (REVOCATION_FAIL_MODE), not a silent "not blacklisted".
 */
async function isTokenBlacklisted(token) {
  const client = await getReadyClient();
  try {
    const result = await client.exists(`blacklist:${token}`);
    return result === 1;
  } catch (error) {
    console.error("Error checking token blacklist:", error);
    throw new RedisUnavailableError(error.message);
  }
}

/**
 * Get blacklist info for token (for debugging)
 */
async function getBlacklistInfo(token) {
  try {
    const client = getRedisClient();
    const key = `blacklist:${token}`;

    const [value, ttl] = await Promise.all([client.get(key), client.ttl(key)]);

    if (!value) {
      return null;
    }

    return {
      ...JSON.parse(value),
      remainingTTL: ttl,
    };
  } catch (error) {
    console.error("Error getting blacklist info:", error);
    return null;
  }
}

/**
 * Clean up expired blacklist entries (manual cleanup)
 * Note: Redis automatically handles TTL cleanup, this is for manual maintenance
 */
async function cleanupExpiredTokens() {
  try {
    const client = getRedisClient();

    // Get all blacklist keys
    const keys = await client.keys("blacklist:*");

    let cleanedCount = 0;
    for (const key of keys) {
      const ttl = await client.ttl(key);

      // TTL -2 means key doesn't exist (expired)
      // TTL -1 means key exists but has no expiry
      if (ttl === -2) {
        cleanedCount++;
      }
    }

    console.log(
      `Redis TTL auto-cleanup: ${cleanedCount} expired tokens removed`
    );
    return cleanedCount;
  } catch (error) {
    console.error("Error during manual cleanup:", error);
    return 0;
  }
}

/**
 * Get blacklist statistics
 */
async function getBlacklistStats() {
  try {
    const client = getRedisClient();

    const keys = await client.keys("blacklist:*");
    const activeTokens = keys.length;

    // Calculate memory usage estimate (rough)
    const avgKeySize = 300; // JWT tokens ~200 chars + prefix + value
    const estimatedMemoryKB = Math.round((activeTokens * avgKeySize) / 1024);

    return {
      activeBlacklistedTokens: activeTokens,
      estimatedMemoryKB,
      redisConnected: client.isReady,
    };
  } catch (error) {
    console.error("Error getting blacklist stats:", error);
    return {
      activeBlacklistedTokens: 0,
      estimatedMemoryKB: 0,
      redisConnected: false,
      error: error.message,
    };
  }
}

/**
 * Disconnect Redis client
 */
async function disconnectRedis() {
  lastConnectFailure = 0;
  if (redisClient) {
    try {
      await redisClient.quit();
      redisClient = null;
      console.log("Redis client disconnected");
    } catch (error) {
      console.error("Error disconnecting Redis:", error);
    }
  }
}

/**
 * Health check for Redis connection
 */
async function redisHealthCheck() {
  try {
    const client = getRedisClient();
    await client.ping();
    return { status: "healthy", connected: true };
  } catch (error) {
    return {
      status: "unhealthy",
      connected: false,
      error: error.message,
    };
  }
}

module.exports = {
  RedisUnavailableError,
  connectRedis,
  getRedisClient,
  getReadyClient,
  blacklistToken,
  isTokenBlacklisted,
  getBlacklistInfo,
  cleanupExpiredTokens,
  getBlacklistStats,
  disconnectRedis,
  redisHealthCheck,
};
