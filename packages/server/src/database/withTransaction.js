const mongoose = require("mongoose");

// Runs fn(session) in a transaction and returns its result. Transactions need a
// replica set; on a standalone mongod the driver rejects the first write.
// fn may run more than once: the driver retries on transient transaction errors.
async function withTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

module.exports = withTransaction;
