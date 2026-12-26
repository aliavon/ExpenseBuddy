"use strict";

const mongoose = require("mongoose");
const { Purchase, Item } = require("../src/database/schemas");
const { mongooseConfig, DATABASE_URL } = require("../src/config");

// Reads every family's purchases on purpose: it turns the legacy per-purchase name and
// category into Items, one per family and name.
const UNSCOPED = { skipTenantScope: true };

function chooseCategory(group) {
  const categories = group
    .map((p) => p.category)
    .filter((cat) => cat && cat.trim() !== "");
  const distinct = [...new Set(categories)];
  if (distinct.length <= 1) return distinct[0] || "";

  const frequency = {};
  categories.forEach((cat) => {
    frequency[cat] = (frequency[cat] || 0) + 1;
  });
  return Object.keys(frequency).reduce((a, b) =>
    frequency[a] > frequency[b] ? a : b
  );
}

async function runMigration() {
  try {
    console.log("Connecting to database...");
    await mongoose.connect(DATABASE_URL, mongooseConfig);
    console.log("Connected to database");

    // lean: name and category are legacy fields the schema no longer has
    const purchases = await Purchase.find({}).setOptions(UNSCOPED).lean();
    console.log(`Found ${purchases.length} purchases`);

    const grouped = new Map();
    let withoutFamily = 0;
    for (const purchase of purchases) {
      if (!purchase.name) continue;
      if (!purchase.familyId) {
        withoutFamily += 1;
        continue;
      }
      const key = `${purchase.familyId}:${purchase.name}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(purchase);
    }
    if (withoutFamily) {
      console.warn(
        `${withoutFamily} purchase(s) have no familyId and were skipped: run backfill-family-ids.js first`
      );
    }

    for (const group of grouped.values()) {
      const { familyId, name } = group[0];
      const chosenCategory = chooseCategory(group);

      let item = await Item.findOne({ name, familyId });
      if (!item) {
        item = await Item.create({ familyId, name, category: chosenCategory });
        console.log(
          `Created item for '${name}' with category '${chosenCategory}'`
        );
      } else if (item.category !== chosenCategory) {
        item.category = chosenCategory;
        await item.save();
        console.log(
          `Updated item for '${name}' with new category '${chosenCategory}'`
        );
      }

      await Purchase.updateMany(
        { _id: { $in: group.map((p) => p._id) } },
        { $set: { itemId: item._id } }
      ).setOptions(UNSCOPED);
      console.log(`Updated ${group.length} purchases for item '${name}'`);
    }

    console.log("Migration completed successfully.");
  } catch (err) {
    console.error("Migration failed:", err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log("Disconnected from database");
  }
}

module.exports = { runMigration, chooseCategory };

if (require.main === module) {
  runMigration();
}
