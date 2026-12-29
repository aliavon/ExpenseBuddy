const mongoose = require("mongoose");
const crypto = require("crypto");
const fs = require("fs").promises;
const path = require("path");
const { mongooseConfig, DATABASE_URL } = require("../src/config");

const {
  User,
  Family,
  Currency,
  Purchase,
  FamilyIncome,
} = require("../src/database/schemas");

const BATCH_SIZE = 100;
const CHECKPOINT_DIR =
  process.env.MIGRATION_CHECKPOINT_DIR || path.join(__dirname, "checkpoints");

const SECRET_USER_FIELDS = [
  "password",
  "passwordResetToken",
  "passwordResetExpires",
  "emailVerificationToken",
  "emailVerificationExpires",
];
const MIGRATED_USER_FIELDS = [
  "email",
  "familyId",
  "roleInFamily",
  "isEmailVerified",
  "lastLoginAt",
  "mustResetPassword",
];
const UNSCOPED = { skipTenantScope: true };

// A password nobody is told: the user sets their own through a password reset. The User
// pre-save hook hashes it.
function randomPassword() {
  return crypto.randomBytes(32).toString("base64url");
}

async function createDefaultCurrency() {
  console.log("Creating default USD currency...");

  try {
    let currency = await Currency.findOne({ code: "USD" });

    if (!currency) {
      currency = await Currency.create({
        code: "USD",
        name: "US Dollar",
        symbol: "$",
        isActive: true,
      });
      console.log("Created new USD currency");
    } else {
      if (!currency.isActive) {
        currency.isActive = true;
        await currency.save();
        console.log("Activated existing USD currency");
      } else {
        console.log("USD currency already exists and is active");
      }
    }

    return currency;
  } catch (error) {
    console.error("Error creating default currency:", error);
    throw error;
  }
}

async function createLegacyFamily(currencyId) {
  console.log("Creating Legacy Family...");

  try {
    let family = await Family.findOne({ name: "Legacy Family" });

    if (!family) {
      const tempOwnerId = new mongoose.Types.ObjectId();

      family = await Family.create({
        name: "Legacy Family",
        description:
          "Auto-created family for existing users during authentication migration",
        currency: currencyId,
        timezone: "UTC",
        isActive: true,
        ownerId: tempOwnerId,
      });
      console.log("Created Legacy Family with temporary owner");
    } else {
      console.log("Legacy Family already exists");
    }

    return family;
  } catch (error) {
    console.error("Error creating Legacy Family:", error);
    throw error;
  }
}

async function migrateUsers(familyId) {
  console.log("Migrating users with authentication fields...");

  try {
    const usersToMigrate = await User.find({
      email: { $exists: false },
    }).sort({ createdAt: 1 });

    let migrated = 0;
    let skipped = 0;
    let ownerUser = null;

    for (const [index, user] of usersToMigrate.entries()) {
      try {
        const tempEmail = `user${user._id}@temp-expensebuddy.com`;

        const roleInFamily = index === 0 ? "OWNER" : "MEMBER";

        user.email = tempEmail;
        user.password = randomPassword();
        user.mustResetPassword = true;
        user.familyId = familyId;
        user.roleInFamily = roleInFamily;
        user.isEmailVerified = false;
        user.lastLoginAt = null;

        await user.save();

        if (index === 0) {
          ownerUser = user;
        }

        migrated++;
        console.log(
          `Migrated user: ${user.firstName} ${user.lastName} (${roleInFamily})`
        );
      } catch (userError) {
        console.error(`Failed to migrate user ${user._id}:`, userError.message);
        skipped++;
      }
    }

    if (ownerUser) {
      await Family.findByIdAndUpdate(familyId, { ownerId: ownerUser._id });
      console.log(
        `Set ${ownerUser.firstName} ${ownerUser.lastName} as Legacy Family owner`
      );
    }

    console.log(
      `User migration complete: ${migrated} migrated, ${skipped} skipped`
    );

    return { migrated, skipped, ownerUserId: ownerUser?._id };
  } catch (error) {
    console.error("Error migrating users:", error);
    throw error;
  }
}

async function migrateFamilyIncomes(familyId) {
  console.log("Migrating FamilyIncome records...");

  try {
    let migrated = 0;
    let skipped = 0;
    let batchesProcessed = 0;
    let totalRecords = 0;

    let batch;

    do {
      batch = await FamilyIncome.find({
        $or: [{ familyId: { $exists: false } }, { familyId: null }],
      })
        .setOptions(UNSCOPED)
        .limit(BATCH_SIZE);

      if (batch.length === 0) break;

      totalRecords = await FamilyIncome.countDocuments({
        $or: [{ familyId: { $exists: false } }, { familyId: null }],
      }).setOptions(UNSCOPED);

      console.log(
        `Processing FamilyIncome batch: ${migrated + 1}-${
          migrated + batch.length
        } of ${totalRecords + migrated}`
      );

      const batchIds = batch.map((record) => record._id);
      const updateResult = await FamilyIncome.updateMany(
        { _id: { $in: batchIds } },
        { $set: { familyId: familyId } }
      ).setOptions(UNSCOPED);

      migrated += updateResult.modifiedCount;
      batchesProcessed++;
    } while (batch.length === BATCH_SIZE);

    console.log(
      `FamilyIncome migration complete: ${migrated} migrated, ${skipped} skipped, ${batchesProcessed} batches`
    );

    return { migrated, skipped, batchesProcessed };
  } catch (error) {
    console.error("Error migrating FamilyIncome records:", error);
    throw error;
  }
}

async function migratePurchases(familyId, defaultCreatedByUserId) {
  console.log("Migrating Purchase records...");

  try {
    let migrated = 0;
    let skipped = 0;
    let batchesProcessed = 0;
    let totalRecords = 0;

    let batch;

    do {
      batch = await Purchase.find({
        $or: [{ familyId: { $exists: false } }, { familyId: null }],
      })
        .setOptions(UNSCOPED)
        .limit(BATCH_SIZE);

      if (batch.length === 0) break;

      totalRecords = await Purchase.countDocuments({
        $or: [{ familyId: { $exists: false } }, { familyId: null }],
      }).setOptions(UNSCOPED);

      console.log(
        `Processing Purchase batch: ${migrated + 1}-${
          migrated + batch.length
        } of ${totalRecords + migrated}`
      );

      const batchIds = batch.map((record) => record._id);
      const updateResult = await Purchase.updateMany(
        { _id: { $in: batchIds } },
        {
          $set: {
            familyId: familyId,
            createdByUserId: defaultCreatedByUserId,
          },
        }
      ).setOptions(UNSCOPED);

      migrated += updateResult.modifiedCount;
      batchesProcessed++;
    } while (batch.length === BATCH_SIZE);

    console.log(
      `Purchase migration complete: ${migrated} migrated, ${skipped} skipped, ${batchesProcessed} batches`
    );

    return { migrated, skipped, batchesProcessed };
  } catch (error) {
    console.error("Error migrating Purchase records:", error);
    throw error;
  }
}

async function createIndexes() {
  console.log("Creating database indexes...");

  const indexesToCreate = [
    {
      collection: User,
      indexes: [
        { email: 1 },
        { familyId: 1 },
        { emailVerificationToken: 1 },
        { passwordResetToken: 1 },
      ],
    },

    {
      collection: Family,
      indexes: [{ inviteCode: 1 }, { ownerId: 1 }],
    },

    {
      collection: Purchase,
      indexes: [
        { familyId: 1 },
        { createdByUserId: 1 },
        { familyId: 1, date: -1 },
      ],
    },

    {
      collection: FamilyIncome,
      indexes: [{ familyId: 1 }, { userId: 1 }, { familyId: 1, date: -1 }],
    },
  ];

  const created = [];
  const errors = [];

  for (const { collection, indexes } of indexesToCreate) {
    const collectionName = collection.collection.name;
    console.log(`Creating indexes for ${collectionName}...`);

    for (const index of indexes) {
      try {
        await collection.collection.createIndex(index, {
          background: true,
          ...(index.email && { unique: true }),
        });

        const indexName = Object.keys(index).join("_");
        created.push(`${collectionName}.${indexName}`);
        console.log(`  Created index: ${indexName}`);
      } catch (error) {
        if (error.code === 11000 || error.message.includes("already exists")) {
          console.log(
            `  Index already exists: ${Object.keys(index).join("_")}`
          );
        } else {
          const errorMsg = `Failed to create index ${Object.keys(index).join(
            "_"
          )} on ${collectionName}: ${error.message}`;
          errors.push(errorMsg);
          console.error(`  ${errorMsg}`);
        }
      }
    }
  }

  console.log(
    `Index creation complete: ${created.length} created, ${errors.length} errors`
  );

  return { created, errors };
}

async function verifyDataIntegrity() {
  console.log("Verifying data integrity...");

  const errors = [];
  const validations = {};

  try {
    const usersWithoutEmail = await User.countDocuments({
      email: { $exists: false },
    });
    validations.usersWithEmail = usersWithoutEmail === 0;
    if (usersWithoutEmail > 0) {
      errors.push(`Found users without email addresses`);
    }

    const usersWithoutFamily = await User.countDocuments({
      familyId: { $exists: false },
    });
    validations.usersWithFamily = usersWithoutFamily === 0;
    if (usersWithoutFamily > 0) {
      errors.push(`Found users without familyId`);
    }

    const familiesWithoutOwner = await Family.countDocuments({
      ownerId: { $exists: false },
    });
    validations.familiesWithOwner = familiesWithoutOwner === 0;
    if (familiesWithoutOwner > 0) {
      errors.push(`Found families without owner`);
    }

    const familyIncomesWithoutFamily = await FamilyIncome.countDocuments({
      $or: [{ familyId: { $exists: false } }, { familyId: null }],
    }).setOptions(UNSCOPED);
    validations.familyIncomesLinked = familyIncomesWithoutFamily === 0;
    if (familyIncomesWithoutFamily > 0) {
      errors.push(`Found FamilyIncome records without familyId`);
    }

    const purchasesWithoutFamily = await Purchase.countDocuments({
      $or: [{ familyId: { $exists: false } }, { familyId: null }],
    }).setOptions(UNSCOPED);
    const purchasesWithoutCreator = await Purchase.countDocuments({
      $or: [{ createdByUserId: { $exists: false } }, { createdByUserId: null }],
    }).setOptions(UNSCOPED);
    validations.purchasesLinked =
      purchasesWithoutFamily === 0 && purchasesWithoutCreator === 0;
    if (purchasesWithoutFamily > 0) {
      errors.push(`Found Purchase records without familyId`);
    }
    if (purchasesWithoutCreator > 0) {
      errors.push(`Found Purchase records without createdByUserId`);
    }

    const userIndexes = await User.collection.indexes();
    const emailIndex = userIndexes.find((idx) => idx.key.email === 1);
    validations.indexesCreated = !!emailIndex;
    if (!emailIndex) {
      errors.push(`Email index not found on User collection`);
    }

    const isValid = errors.length === 0;

    if (isValid) {
      console.log("Data integrity verification passed");
    } else {
      console.error(
        `Data integrity verification failed with ${errors.length} errors`
      );
      errors.forEach((error) => console.error(`  - ${error}`));
    }

    return { isValid, errors, validations };
  } catch (error) {
    console.error("Error verifying data integrity:", error);
    throw error;
  }
}

async function createCheckpoint() {
  console.log("Creating database checkpoint...");

  try {
    await fs.mkdir(CHECKPOINT_DIR, { recursive: true });

    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const checkpointData = {
      timestamp,
      collections: {},
    };

    console.log("Backing up collections...");

    // Users are saved without their secrets; which secrets each user had is kept by name
    // only, so a rollback can leave the stored values in place
    const users = await User.find({})
      .select(SECRET_USER_FIELDS.map((field) => `+${field}`).join(" "))
      .lean();
    checkpointData.secretsPresent = {};
    checkpointData.collections.users = users.map((user) => {
      const present = SECRET_USER_FIELDS.filter((f) => user[f] !== undefined);
      if (present.length) checkpointData.secretsPresent[user._id] = present;
      const copy = { ...user };
      for (const field of SECRET_USER_FIELDS) delete copy[field];
      return copy;
    });
    checkpointData.collections.families = await Family.find({}).lean();
    checkpointData.collections.currencies = await Currency.find({}).lean();
    checkpointData.collections.purchases = await Purchase.find({})
      .setOptions(UNSCOPED)
      .lean();
    checkpointData.collections.familyIncomes = await FamilyIncome.find({})
      .setOptions(UNSCOPED)
      .lean();

    console.log(`Checkpoint created:`);
    console.log(`  - Users: ${checkpointData.collections.users.length}`);
    console.log(`  - Families: ${checkpointData.collections.families.length}`);
    console.log(
      `  - Currencies: ${checkpointData.collections.currencies.length}`
    );
    console.log(
      `  - Purchases: ${checkpointData.collections.purchases.length}`
    );
    console.log(
      `  - FamilyIncomes: ${checkpointData.collections.familyIncomes.length}`
    );

    const checkpointFile = path.join(
      CHECKPOINT_DIR,
      `checkpoint-${timestamp}.json`
    );
    // owner-only: the file holds every user's name and address
    await fs.writeFile(
      checkpointFile,
      JSON.stringify(checkpointData, null, 2),
      {
        mode: 0o600,
      }
    );

    console.log(`Checkpoint saved to: ${checkpointFile}`);

    return checkpointData;
  } catch (error) {
    console.error("Error creating checkpoint:", error);
    throw error;
  }
}

async function restoreFromCheckpoint(checkpointData) {
  console.log("Restoring database from checkpoint...");

  try {
    const errors = [];

    // Users are put back one by one: only the fields the migration wrote are undone and
    // the stored secrets stay as they are, so no password is lost or invented
    console.log("Restoring users...");
    const before = checkpointData.collections.users;
    await User.deleteMany({ _id: { $nin: before.map((u) => u._id) } });
    for (const user of before) {
      const { _id, ...fields } = user;
      const unset = {};
      for (const field of MIGRATED_USER_FIELDS) {
        if (!(field in fields)) unset[field] = "";
      }
      for (const field of SECRET_USER_FIELDS) {
        if (!(checkpointData.secretsPresent[_id] || []).includes(field)) {
          unset[field] = "";
        }
      }
      await User.collection.updateOne(
        { _id },
        {
          $set: fields,
          ...(Object.keys(unset).length ? { $unset: unset } : {}),
        }
      );
    }
    console.log(`Restored ${before.length} users`);

    // The other collections are replaced as they were. The raw driver is used because the
    // saved rows may lack a familyId, which the schema no longer accepts.
    await Family.deleteMany({});
    await Currency.deleteMany({});
    await Purchase.deleteMany({}).setOptions(UNSCOPED);
    await FamilyIncome.deleteMany({}).setOptions(UNSCOPED);

    for (const [Model, rows, label] of [
      [Family, checkpointData.collections.families, "families"],
      [Currency, checkpointData.collections.currencies, "currencies"],
      [Purchase, checkpointData.collections.purchases, "purchases"],
      [
        FamilyIncome,
        checkpointData.collections.familyIncomes,
        "family incomes",
      ],
    ]) {
      if (rows.length > 0) {
        await Model.collection.insertMany(rows);
        console.log(`Restored ${rows.length} ${label}`);
      }
    }

    console.log("Database restoration complete");

    return { restored: true, errors };
  } catch (error) {
    console.error("Error restoring from checkpoint:", error);
    throw error;
  }
}

async function rollbackMigration(checkpointData) {
  console.log("Rolling back migration...");

  try {
    const errors = [];

    await restoreFromCheckpoint(checkpointData);

    try {
      await User.collection.dropIndex({ email: 1 });
      console.log("Dropped email index");
    } catch (error) {
      if (!error.message.includes("index not found")) {
        errors.push(`Failed to drop email index: ${error.message}`);
      }
    }

    console.log("Migration rollback complete");

    return { success: true, errors };
  } catch (error) {
    console.error("Error rolling back migration:", error);
    return { success: false, errors: [error.message] };
  }
}

async function runMigration() {
  console.log("Starting Authentication Migration...");
  console.log("====================================");

  console.log("Connecting to MongoDB...");
  await mongoose.connect(DATABASE_URL, mongooseConfig);
  console.log("Connected to MongoDB");

  let checkpoint;

  try {
    console.log("\nStep 0: Creating checkpoint...");
    checkpoint = await createCheckpoint();

    console.log("\nStep 1: Default Currency");
    const defaultCurrency = await createDefaultCurrency();

    console.log("\nStep 2: Legacy Family");
    const legacyFamily = await createLegacyFamily(defaultCurrency._id);

    console.log("\nStep 3: User Migration");
    const userMigration = await migrateUsers(legacyFamily._id);

    if (userMigration.migrated === 0) {
      console.log("No users to migrate, migration complete!");
      return;
    }

    console.log("\nStep 4: FamilyIncome Migration");
    await migrateFamilyIncomes(legacyFamily._id);

    console.log("\nStep 5: Purchase Migration");
    await migratePurchases(legacyFamily._id, userMigration.ownerUserId);

    console.log("\nStep 6: Index Creation");
    await createIndexes();

    console.log("\nStep 7: Data Integrity Verification");
    const integrity = await verifyDataIntegrity();

    if (!integrity.isValid) {
      console.error("Data integrity check failed!");
      console.log("\nRolling back migration...");
      await rollbackMigration(checkpoint);
      process.exit(1);
    }

    console.log("\nAuthentication Migration Complete!");
    console.log("=====================================");
    console.log(`Migration successful`);
    console.log(`Users migrated: ${userMigration.migrated}`);
    console.log(`Default currency: ${defaultCurrency.code}`);
    console.log(`Legacy family created: ${legacyFamily.name}`);
    console.log("");
    console.log(
      "IMPORTANT: every migrated user has a random password nobody knows."
    );
    console.log(
      "   They cannot log in until they reset it (mustResetPassword)."
    );
    console.log(
      "   Their email is a placeholder (user<id>@temp-expensebuddy.com):"
    );
    console.log(
      "   set a real address for each user before they can receive a reset link."
    );
    console.log("");
  } catch (error) {
    console.error("\nMigration failed:", error);

    if (checkpoint) {
      console.log("\nRolling back migration...");
      try {
        await rollbackMigration(checkpoint);
        console.log("Rollback successful");
      } catch (rollbackError) {
        console.error("Rollback failed:", rollbackError);
      }
    }

    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log("Disconnected from MongoDB");
  }
}

module.exports = {
  createDefaultCurrency,
  createLegacyFamily,
  migrateUsers,
  migrateFamilyIncomes,
  migratePurchases,
  createIndexes,
  verifyDataIntegrity,
  createCheckpoint,
  restoreFromCheckpoint,
  rollbackMigration,
  runMigration,
};

if (require.main === module) {
  runMigration()
    .then(() => {
      console.log("Migration process complete");
      process.exit(0);
    })
    .catch((error) => {
      console.error("Migration process failed:", error);
      process.exit(1);
    });
}
