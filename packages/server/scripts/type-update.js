"use strict";

const mongoose = require("mongoose");
const Purchase = require("../src/database/schemas/Purchase");
const { mongooseConfig, DATABASE_URL } = require("../src/config");

// Repairs purchases whose itemId was stored as a string. It covers every family on purpose.
const UNSCOPED = { skipTenantScope: true };

async function runMigration() {
  try {
    console.log("Connecting to database...");
    await mongoose.connect(DATABASE_URL, mongooseConfig);
    console.log("Connected to database");

    const purchases = await Purchase.find({
      itemId: { $type: "string" },
    }).setOptions(UNSCOPED);
    console.log(`Found ${purchases.length} purchases with itemId as string`);

    for (const purchase of purchases) {
      try {
        const newItemId = new mongoose.Types.ObjectId(purchase.itemId);
        await Purchase.updateOne(
          { _id: purchase._id },
          { $set: { itemId: newItemId } }
        ).setOptions(UNSCOPED);
        console.log(
          `Updated purchase ${purchase._id} with new itemId ${newItemId}`
        );
      } catch (err) {
        console.error(
          `Error updating purchase ${purchase._id}: ${err.message}`
        );
      }
    }

    console.log("Migration completed successfully.");
  } catch (err) {
    console.error("Migration failed:", err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log("Disconnected from database.");
  }
}

module.exports = { runMigration };

if (require.main === module) {
  runMigration();
}
