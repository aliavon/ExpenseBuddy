"use strict";

const mongoose = require("mongoose");
const {
  User,
  Purchase,
  FamilyIncome,
  IncomeType,
  Item,
  InventoryMovement,
  InventoryStock,
  ShoppingList,
  ShoppingListItem,
} = require("../src/database/schemas");
const { mongooseConfig, DATABASE_URL } = require("../src/config");

const BULK_BATCH = 500;
const UNSCOPED = { skipTenantScope: true };
const NO_FAMILY = { familyId: null }; // matches a missing field as well

/**
 * Gives every row of the family-scoped models a familyId, so the field can be required.
 * A row is linked only when the data says which family it belongs to:
 *  - through the user who created it (createdByUserId, contributorId, lastAdjustedByUserId),
 *    when that user is in a family;
 *  - a stock movement also through its purchase or shopping list;
 *  - an item or an income type through the rows that use it, when all of them belong to one
 *    family; one used by several families is left for a person to split.
 * Anything else is listed in the report with the reason and is never guessed.
 * Idempotent; writes only with apply, a dry run reports the same result.
 */
async function backfillFamilyIds({ apply = false, log = console.log } = {}) {
  const linked = {};
  const unlinkable = {};
  const planned = new Map(); // "Model:id" -> familyId, so a dry run sees its own decisions
  const writes = new Map(); // Model -> bulk operations

  const key = (name, id) => `${name}:${id}`;
  const note = (name, id, reason) => {
    (unlinkable[name] ||= []).push({ id: String(id), reason });
  };

  const queue = async (Model, id, familyId, { force = false } = {}) => {
    planned.set(key(Model.modelName, id), String(familyId));
    linked[Model.modelName] = (linked[Model.modelName] || 0) + 1;
    const list = writes.get(Model) || [];
    list.push({
      updateOne: {
        filter: { _id: id, ...NO_FAMILY },
        update: { $set: { familyId } },
      },
    });
    writes.set(Model, list);
    if (list.length >= BULK_BATCH || force) await flush(Model);
  };
  const flush = async (Model) => {
    const list = writes.get(Model) || [];
    if (apply && list.length) await Model.bulkWrite(list, { ordered: false });
    writes.set(Model, []);
  };

  const userFamily = new Map();
  for await (const user of User.find({ familyId: { $ne: null } })
    .select("familyId")
    .lean()) {
    userFamily.set(String(user._id), String(user.familyId));
  }

  // family of a row of Model: what it has, or what this run decided for it
  const cache = new Map();
  const familyOf = async (Model, id) => {
    if (!id) return null;
    const k = key(Model.modelName, id);
    if (planned.has(k)) return planned.get(k);
    if (!cache.has(k)) {
      const row = await Model.findById(id)
        .select("familyId")
        .setOptions(UNSCOPED)
        .lean();
      cache.set(k, row && row.familyId ? String(row.familyId) : null);
    }
    return cache.get(k);
  };

  const unlinked = (Model, fields) =>
    Model.find(NO_FAMILY).select(fields).setOptions(UNSCOPED).lean().cursor();

  // one pass over the rows of Model that still have no family; `resolve` returns a familyId
  // or a reason string prefixed with "!"
  const link = async (Model, fields, resolve) => {
    for await (const row of unlinked(Model, fields)) {
      // a dry run still sees rows it decided on earlier in this run
      if (planned.has(key(Model.modelName, row._id))) continue;
      const result = await resolve(row);
      if (result && !String(result).startsWith("!")) {
        await queue(Model, row._id, result);
      } else if (
        !unlinkable[Model.modelName]?.some((u) => u.id === String(row._id))
      ) {
        note(Model.modelName, row._id, String(result || "!no link").slice(1));
      }
    }
    await flush(Model);
  };

  const byUser = (field) => (row) =>
    userFamily.get(String(row[field])) ||
    (row[field] ? `!${field} user has no family` : `!no ${field}`);

  // clear a reason that a later pass resolved
  const forget = (Model) => {
    const done = new Set(
      [...planned.keys()]
        .filter((k) => k.startsWith(`${Model.modelName}:`))
        .map((k) => k.split(":")[1])
    );
    if (unlinkable[Model.modelName]) {
      unlinkable[Model.modelName] = unlinkable[Model.modelName].filter(
        (u) => !done.has(u.id)
      );
    }
  };

  await link(Purchase, "createdByUserId", byUser("createdByUserId"));
  await link(FamilyIncome, "contributorId", byUser("contributorId"));
  await link(ShoppingList, "createdByUserId", byUser("createdByUserId"));
  await link(
    InventoryMovement,
    "createdByUserId purchaseId shoppingListId",
    async (row) => {
      return (
        userFamily.get(String(row.createdByUserId)) ||
        (await familyOf(Purchase, row.purchaseId)) ||
        (await familyOf(ShoppingList, row.shoppingListId)) ||
        "!no creator, purchase or shopping list in a family"
      );
    }
  );
  await link(
    InventoryStock,
    "lastAdjustedByUserId",
    byUser("lastAdjustedByUserId")
  );

  // which families use each id of `field`, from the rows of Model that have (or were just
  // given) a family
  const usage = async (Model, field, wanted) => {
    for await (const row of Model.find({ [field]: { $ne: null } })
      .select(`${field} familyId`)
      .setOptions(UNSCOPED)
      .lean()
      .cursor()) {
      const owner = row.familyId
        ? String(row.familyId)
        : planned.get(key(Model.modelName, row._id));
      if (!owner) continue;
      const id = String(row[field]);
      if (!wanted.has(id)) wanted.set(id, new Set());
      wanted.get(id).add(owner);
    }
  };
  const resolveUsed = (wanted) => (row) => {
    const families = wanted.get(String(row._id));
    if (!families || families.size === 0)
      return "!not used by any row with a family";
    if (families.size > 1) return `!used by ${families.size} families`;
    return [...families][0];
  };

  const itemUse = new Map();
  await usage(Purchase, "itemId", itemUse);
  await usage(InventoryStock, "itemId", itemUse);
  await usage(InventoryMovement, "itemId", itemUse);
  for await (const line of ShoppingListItem.find({ itemId: { $ne: null } })
    .select("itemId shoppingListId")
    .lean()
    .cursor()) {
    const owner = await familyOf(ShoppingList, line.shoppingListId);
    if (!owner) continue;
    const id = String(line.itemId);
    if (!itemUse.has(id)) itemUse.set(id, new Set());
    itemUse.get(id).add(owner);
  }
  await link(Item, "_id", resolveUsed(itemUse));

  const typeUse = new Map();
  await usage(FamilyIncome, "typeId", typeUse);
  await link(IncomeType, "_id", resolveUsed(typeUse));

  // rows that could not be linked through a user may be linkable through their item
  await link(
    InventoryStock,
    "itemId",
    async (row) =>
      (await familyOf(Item, row.itemId)) || "!its item has no family"
  );
  await link(
    InventoryMovement,
    "itemId",
    async (row) =>
      (await familyOf(Item, row.itemId)) || "!its item has no family"
  );
  for (const Model of [InventoryStock, InventoryMovement]) forget(Model);

  const total = Object.values(linked).reduce((a, b) => a + b, 0);
  const left = Object.values(unlinkable).reduce((a, b) => a + b.length, 0);
  log(
    `${
      apply ? "applied" : "dry run"
    }: ${total} row(s) linked, ${left} row(s) left without a family`
  );
  for (const [name, count] of Object.entries(linked))
    log(`  linked ${name}: ${count}`);
  for (const [name, rows] of Object.entries(unlinkable)) {
    for (const { id, reason } of rows)
      log(`  cannot link ${name} ${id}: ${reason}`);
  }
  return { linked, unlinkable };
}

async function main() {
  const apply = process.argv.includes("--apply");
  await mongoose.connect(DATABASE_URL, mongooseConfig);
  try {
    const { unlinkable } = await backfillFamilyIds({ apply });
    if (!apply) console.log("nothing was written; pass --apply to write");
    if (Object.keys(unlinkable).length) {
      console.log(
        "rows listed above still have no family: link or delete them by hand before the field is required"
      );
    }
  } finally {
    await mongoose.disconnect();
  }
}

module.exports = { backfillFamilyIds };

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
