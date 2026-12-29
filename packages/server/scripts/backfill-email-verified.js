"use strict";

const mongoose = require("mongoose");
const { User } = require("../src/database/schemas");
const { mongooseConfig, DATABASE_URL } = require("../src/config");

/**
 * Marks existing users as email-verified, so enforcing verification at sign-in does not lock out
 * accounts created before it. Users who must reset their password are left alone: the reset link
 * verifies them. Idempotent; reports what it would change unless apply is true.
 */
async function backfillEmailVerified({
  apply = false,
  log = console.log,
} = {}) {
  const unverified = {
    isEmailVerified: { $ne: true },
    mustResetPassword: { $ne: true },
  };
  const count = await User.countDocuments(unverified);
  if (apply && count) {
    await User.updateMany(unverified, { $set: { isEmailVerified: true } });
  }
  log(
    `${apply ? "applied" : "dry run"}: ${count} unverified user(s) ${
      apply ? "marked" : "would be marked"
    } verified`
  );
  return { count };
}

async function main() {
  const apply = process.argv.includes("--apply");
  await mongoose.connect(DATABASE_URL, mongooseConfig);
  try {
    await backfillEmailVerified({ apply });
    if (!apply) console.log("nothing was written; pass --apply to write");
  } finally {
    await mongoose.disconnect();
  }
}

module.exports = { backfillEmailVerified };

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
