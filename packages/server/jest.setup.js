const { MongoMemoryReplSet } = require("mongodb-memory-server");
const mongoose = require("mongoose");

// The same global options as the server entry point, so a query behaves in tests as it does live
mongoose.set(
  "strictQuery",
  require("./src/config").mongooseGlobals.strictQuery
);

let mongod;

// mongod can fail to come up on the port the library picked: another worker took it between the
// library's free-port probe and mongod's bind (exit code 48), or on Windows the port falls into a
// reserved range (EACCES). create() rejects and every test in the file fails, so start again.
async function startReplSet() {
  const maxAttempts = 5;
  for (let attempt = 1; ; attempt += 1) {
    try {
      // A one-member replica set: multi-document transactions do not run on a standalone mongod.
      return await MongoMemoryReplSet.create({
        replSet: { count: 1, storageEngine: "wiredTiger" },
        binary: {
          version: "6.0.4",
        },
      });
    } catch (error) {
      if (attempt >= maxAttempts) {
        throw error;
      }
    }
  }
}

beforeAll(async () => {
  mongod = await startReplSet();
  const uri = mongod.getUri();
  await mongoose.connect(uri, {
    maxPoolSize: 1, // Limit connection pool size for tests
  });
}, 120000); // a replica set starts slower than a standalone mongod under parallel workers

afterAll(async () => {
  try {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.dropDatabase();
      await mongoose.connection.close();
    }
  } catch (error) {
    console.warn("Error during database cleanup:", error.message);
  }

  try {
    if (mongod) {
      await mongod.stop();
    }
  } catch (error) {
    console.warn("Error stopping MongoDB Memory Server:", error.message);
  }
}, 10000); // Increase timeout to 10 seconds

// The default 5s hook timeout is too short for deleteMany on a busy machine with parallel workers.
beforeEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    const collection = collections[key];
    await collection.deleteMany({});
  }
}, 30000);

// Mock logger
const mockLogger = {
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
  debug: jest.fn(),
};

global.mockLogger = mockLogger;

// Test utilities
global.createMockId = () => new mongoose.Types.ObjectId().toString();

// Create mock user for testing
global.createMockUser = (overrides = {}) => {
  const _id = overrides._id || new mongoose.Types.ObjectId();
  return {
    _id,
    id: _id.toString(),
    email: "test@example.com",
    firstName: "Test",
    lastName: "User",
    familyId: new mongoose.Types.ObjectId().toString(),
    roleInFamily: "OWNER",
    isActive: true,
    isEmailVerified: true,
    ...overrides,
  };
};

// The default mock user is a system administrator unless a test says otherwise
process.env.SYSTEM_ADMIN_EMAILS = "test@example.com";

// Create mock family for testing
global.createMockFamily = (overrides = {}) => ({
  id: new mongoose.Types.ObjectId().toString(),
  name: "Test Family",
  ownerId: new mongoose.Types.ObjectId().toString(),
  currency: new mongoose.Types.ObjectId().toString(),
  timezone: "UTC",
  isActive: true,
  ...overrides,
});

// Built from the functions the server uses: buildAuthContext gives the auth shape and
// permissions, and the loaders are the real ones, wrapped in spies so a test can still stub load.
global.createMockContext = (overrides = {}) => {
  const { buildAuthContext } = require("./src/auth/authContext");
  const createItemLoader = require("./src/loaders/itemLoader");
  const createIncomeTypeLoader = require("./src/loaders/incomeTypeLoader");
  const createUserLoader = require("./src/loaders/userLoader");
  const createCurrencyLoader = require("./src/loaders/currencyLoader");

  const user = global.createMockUser();
  const family = {
    ...global.createMockFamily({ id: user.familyId }),
    _id: new mongoose.Types.ObjectId(user.familyId),
  };
  const spied = (loader) => {
    jest.spyOn(loader, "load");
    return loader;
  };

  return {
    schemas: require("./src/database/schemas"),
    logger: mockLogger,
    loaders: {
      itemLoader: spied(createItemLoader(user.familyId)),
      incomeTypeLoader: spied(createIncomeTypeLoader(user.familyId)),
      userLoader: spied(createUserLoader()),
      currencyLoader: spied(createCurrencyLoader()),
    },
    auth: buildAuthContext(user, family),
    ...overrides,
  };
};

// The rate limiter talks to Redis; unit tests run without one. Its own test unmocks it.
jest.mock("./src/auth/rateLimiter", () => ({
  consume: jest.fn(async () => {}),
  assertNotLimited: jest.fn(async () => {}),
  recordFailure: jest.fn(async () => {}),
  clearEmail: jest.fn(async () => {}),
}));
