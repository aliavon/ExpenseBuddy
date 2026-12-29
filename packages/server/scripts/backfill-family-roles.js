"use strict";

const mongoose = require("mongoose");
const { User, Family } = require("../src/database/schemas");
const { mongooseConfig, DATABASE_URL } = require("../src/config");

const BULK_BATCH = 500;

/**
 * Makes roleInFamily agree with the family data, so role can be the only
 * authority for family permissions:
 *  - the owner named by Family.ownerId gets OWNER (when still a member);
 *  - a member without any role gets MEMBER;
 *  - ADMIN and any other existing role is never changed.
 * Idempotent; reports what it would change unless apply is true.
 */
async function backfillFamilyRoles({ apply = false, log = console.log } = {}) {
  const report = { owners: 0, members: 0, ownersNotMembers: [] };
  const ops = [];

  const flush = async () => {
    if (apply && ops.length) {
      await User.bulkWrite(ops.splice(0, ops.length), { ordered: false });
    }
    ops.length = 0;
  };

  for await (const family of Family.find({ ownerId: { $ne: null } })
    .select("ownerId")
    .lean()) {
    const owner = await User.findById(family.ownerId)
      .select("familyId roleInFamily")
      .lean();
    if (!owner || String(owner.familyId) !== String(family._id)) {
      report.ownersNotMembers.push(String(family._id));
      continue;
    }
    if (owner.roleInFamily !== "OWNER") {
      report.owners += 1;
      ops.push({
        updateOne: {
          filter: { _id: owner._id },
          update: { $set: { roleInFamily: "OWNER" } },
        },
      });
      if (ops.length >= BULK_BATCH) await flush();
    }
  }
  await flush();

  const roleless = {
    familyId: { $ne: null },
    $or: [{ roleInFamily: null }, { roleInFamily: { $exists: false } }],
  };
  report.members = await User.countDocuments(roleless);
  if (apply && report.members) {
    await User.updateMany(roleless, { $set: { roleInFamily: "MEMBER" } });
  }

  log(
    `${apply ? "applied" : "dry run"}: ${
      report.owners
    } owner(s) set to OWNER, ` +
      `${report.members} role-less member(s) set to MEMBER, ` +
      `${report.ownersNotMembers.length} famil(ies) whose ownerId is not a member`
  );
  if (report.ownersNotMembers.length) {
    log(`families to review by hand: ${report.ownersNotMembers.join(", ")}`);
  }
  return report;
}

async function main() {
  const apply = process.argv.includes("--apply");
  await mongoose.connect(DATABASE_URL, mongooseConfig);
  try {
    await backfillFamilyRoles({ apply });
    if (!apply) console.log("nothing was written; pass --apply to write");
  } finally {
    await mongoose.disconnect();
  }
}

module.exports = { backfillFamilyRoles };

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
