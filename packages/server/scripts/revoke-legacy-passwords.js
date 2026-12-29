"use strict";

const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { User } = require("../src/database/schemas");
const { mongooseConfig, DATABASE_URL } = require("../src/config");

// The password the old auth-migration gave every legacy user
const LEGACY_PASSWORD = "temp123";

/**
 * Finds accounts whose password is still the shared legacy one and locks them: a random
 * password nobody knows, mustResetPassword, and every session ended. Safe to run whether or
 * not the old migration ever ran; an account whose password was changed is not touched.
 * Dry run unless apply is true.
 */
async function revokeLegacyPasswords({
  apply = false,
  log = console.log,
} = {}) {
  const revoked = [];

  const users = await User.find({}).select("+password").lean();
  for (const user of users) {
    if (
      !user.password ||
      !(await bcrypt.compare(LEGACY_PASSWORD, user.password))
    ) {
      continue;
    }
    revoked.push({ id: String(user._id), email: user.email });
    if (apply) {
      await User.updateOne(
        { _id: user._id },
        {
          // hashed by the User update hook
          $set: {
            password: crypto.randomBytes(32).toString("base64url"),
            mustResetPassword: true,
          },
          $inc: { tokenVersion: 1 },
        }
      );
    }
  }

  log(
    `${apply ? "revoked" : "dry run: would revoke"} ${
      revoked.length
    } account(s) still using the legacy password`
  );
  for (const { id, email } of revoked) log(`  ${id} ${email || ""}`);
  return { revoked };
}

async function main() {
  const apply = process.argv.includes("--apply");
  await mongoose.connect(DATABASE_URL, mongooseConfig);
  try {
    await revokeLegacyPasswords({ apply });
    if (!apply) console.log("nothing was written; pass --apply to write");
  } finally {
    await mongoose.disconnect();
  }
}

module.exports = { revokeLegacyPasswords, LEGACY_PASSWORD };

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
