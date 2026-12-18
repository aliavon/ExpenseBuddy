const { MongoMemoryReplSet } = require("mongodb-memory-server");
const mongoose = require("mongoose");

// Suppress MongoDB deprecation warnings
mongoose.set('strictQuery', false);

let mongod;

// On Windows the random free port can fall into a reserved range and the library
// fails with EACCES instead of picking another port, so start again on that error.
async function startReplSet() {
  for (let attempt = 1; ; attempt += 1) {
    try {
      // A one-member replica set: multi-document transactions do not run on a standalone mongod.
      return await MongoMemoryReplSet.create({
        replSet: { count: 1, storageEngine: 'wiredTiger' },
        binary: {
          version: '6.0.4',
        },
      });
    } catch (error) {
      if (attempt >= 10 || !String(error.message).includes('EACCES')) {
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
    console.warn('Error during database cleanup:', error.message);
  }
  
  try {
    if (mongod) {
      await mongod.stop();
    }
  } catch (error) {
    console.warn('Error stopping MongoDB Memory Server:', error.message);
  }
}, 10000); // Increase timeout to 10 seconds

beforeEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    const collection = collections[key];
    await collection.deleteMany({});
  }
});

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
global.createMockUser = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(),
  id: new mongoose.Types.ObjectId().toString(),
  email: "test@example.com",
  firstName: "Test",
  lastName: "User",
  familyId: new mongoose.Types.ObjectId().toString(),
  roleInFamily: "OWNER",
  isActive: true,
  isEmailVerified: true,
  ...overrides,
});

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

global.createMockContext = (overrides = {}) => ({
  schemas: require("./src/database/schemas"),
  logger: mockLogger,
  loaders: {
    itemLoader: { load: jest.fn() },
    incomeTypeLoader: { load: jest.fn() },
    userLoader: { load: jest.fn() },
    currencyLoader: { load: jest.fn() },
  },
  // Mock auth context - can be overridden for specific tests
  auth: {
    isAuthenticated: true,
    user: global.createMockUser(),
    family: global.createMockFamily(),
    permissions: {
      canViewFamilyData: true,
      canModifyFamilyData: true,
      canManageFamily: true,
      canInviteMembers: true,
      canManageMembers: true,
    },
  },
  ...overrides,
}); 