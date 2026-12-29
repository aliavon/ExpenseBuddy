module.exports = {
  testEnvironment: "node",
  // every worker starts its own MongoDB replica set; one per core exhausts memory on a big machine
  maxWorkers: 4,
  // the first test of a worker waits for its in-memory replica set to start, which can pass 5 s on a busy machine
  testTimeout: 30000,
  setupFilesAfterEnv: ["<rootDir>/jest.setup.js"],
  testMatch: ["**/__tests__/**/*.test.js"],
  collectCoverageFrom: [
    "src/**/*.js",
    "!src/**/__tests__/**",
    "!src/database/schemas/index.js",
    "!index.js"
  ],
  coverageDirectory: "coverage",
  coverageReporters: ["text", "lcov", "html"],
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80
    }
  }
}; 