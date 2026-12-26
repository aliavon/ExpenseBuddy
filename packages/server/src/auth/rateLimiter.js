const crypto = require("crypto");
const { GraphQLError } = require("graphql");
const { getRateLimits } = require("../config");
const ERROR_CODES = require("../constants/errorCodes");
const redisClient = require("./redisClient");

const digest = (value) =>
  crypto
    .createHash("sha256")
    .update(String(value).trim().toLowerCase())
    .digest("hex")
    .slice(0, 32);

// One counter per client address and one per email, so one address cannot hammer many
// accounts and many addresses cannot hammer one account.
function counters(scope, { address, email }, limits) {
  const list = [];
  if (address) {
    list.push({
      key: `rl:${scope}:addr:${digest(address)}`,
      max: limits.perAddress,
    });
  }
  if (email) {
    list.push({
      key: `rl:${scope}:email:${digest(email)}`,
      max: limits.perEmail,
    });
  }
  return list;
}

function limited(retryAfterSeconds) {
  return new GraphQLError("Too many attempts, try again later", {
    extensions: { code: ERROR_CODES.RATE_LIMITED, retryAfterSeconds },
  });
}

// When Redis cannot be reached the limiter lets the request through and logs it: logging in
// must not depend on a cache. The token revocation list has its own fail mode.
async function withClient(action) {
  let client;
  try {
    client = await redisClient.getReadyClient();
  } catch (error) {
    console.warn("Rate limiter unavailable, not limiting:", error.message);
    return undefined;
  }
  try {
    return await action(client);
  } catch (error) {
    if (error instanceof GraphQLError) throw error;
    console.warn("Rate limiter failed, not limiting:", error.message);
    return undefined;
  }
}

async function increment(client, key, windowSeconds) {
  const count = await client.incr(key);
  // NX: only a counter without an expiry gets one, so the window starts at the first hit and
  // a counter that lost its expiry between the two commands is fixed by the next hit
  await client.expire(key, windowSeconds, "NX");
  return count;
}

// Counts this request and rejects it once a counter is over its limit.
async function consume(scope, who) {
  const all = getRateLimits();
  await withClient(async (client) => {
    for (const { key, max } of counters(scope, who, all[scope])) {
      const count = await increment(client, key, all.windowSeconds);
      if (count > max) {
        throw limited(Math.max(await client.ttl(key), 1));
      }
    }
  });
}

// Rejects when a counter has already reached its limit, without counting this request.
async function assertNotLimited(scope, who) {
  const all = getRateLimits();
  await withClient(async (client) => {
    for (const { key, max } of counters(scope, who, all[scope])) {
      const count = parseInt(await client.get(key), 10) || 0;
      if (count >= max) {
        throw limited(Math.max(await client.ttl(key), 1));
      }
    }
  });
}

async function recordFailure(scope, who) {
  const all = getRateLimits();
  await withClient(async (client) => {
    for (const { key } of counters(scope, who, all[scope])) {
      await increment(client, key, all.windowSeconds);
    }
  });
}

// A successful login clears the account's counter, not the address's.
async function clearEmail(scope, email) {
  await withClient(async (client) => {
    await client.del(`rl:${scope}:email:${digest(email)}`);
  });
}

module.exports = { consume, assertNotLimited, recordFailure, clearEmail };
