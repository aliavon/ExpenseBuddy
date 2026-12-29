const mongoose = require("mongoose");
const {
  ShoppingList,
  ShoppingListItem,
  Item,
  InventoryMovement,
} = require("../database/schemas");
const {
  SHOPPING_LIST_ITEM_SOURCE,
  SHOPPING_LIST_ITEM_PRIORITY,
  INVENTORY_MOVEMENT_REASON,
} = require("../constants/inventoryEnums");
const ERROR_CODES = require("../constants/errorCodes");
const DomainError = require("../utils/DomainError");
const withTransaction = require("../database/withTransaction");
const { suggestedQuantityFromLowStock } = require("../utils/inventoryUtils");
const { listLowStock, applyListCheckout } = require("./inventoryService");

function toObjectId(id) {
  if (id instanceof mongoose.Types.ObjectId) {
    return id;
  }
  return new mongoose.Types.ObjectId(id);
}

// An archived list is read-only: callers that must still reach it (un-archive,
// delete) pass allowArchived.
async function assertShoppingListInFamily(
  shoppingListId,
  familyOid,
  session,
  { allowArchived = false } = {}
) {
  // looked up by id alone on purpose: "not found" and "somebody else's" are different
  // errors, and the family is compared right below
  const list = await ShoppingList.findById(shoppingListId)
    .setOptions({ skipTenantScope: true })
    .session(session);
  if (!list) {
    throw new DomainError(
      ERROR_CODES.SHOPPING_LIST_NOT_FOUND,
      "Shopping list not found"
    );
  }
  if (!list.familyId || list.familyId.toString() !== familyOid.toString()) {
    throw new DomainError(
      ERROR_CODES.RESOURCE_WRONG_FAMILY,
      "Shopping list does not belong to this family"
    );
  }
  if (list.isArchived && !allowArchived) {
    throw new DomainError(
      ERROR_CODES.SHOPPING_LIST_ARCHIVED,
      "Shopping list is archived"
    );
  }
  return list;
}

async function createList({ familyId, userId, name }) {
  const famOid = toObjectId(familyId);
  const userOid = toObjectId(userId);

  return ShoppingList.create({
    familyId: famOid,
    name,
    createdByUserId: userOid,
  });
}

// A line needs a name, either its own or the one of the catalog item it points at. Checked for
// the whole batch before anything is written.
function assertBatchHasNames(items) {
  for (const row of items) {
    const ownName = row.nameSnapshot && String(row.nameSnapshot).trim();
    if (!ownName && !row.itemId) {
      throw new DomainError(
        ERROR_CODES.VALIDATION_ERROR,
        "A shopping list line needs a name or an item"
      );
    }
  }
}

async function addItems({ familyId, items }) {
  const famOid = toObjectId(familyId);
  assertBatchHasNames(items);

  return withTransaction(async (session) => {
    const results = [];
    for (const row of items) {
      await assertShoppingListInFamily(row.shoppingListId, famOid, session);

      let nameSnapshot = row.nameSnapshot;
      if (row.itemId) {
        const item = await Item.findById(row.itemId)
          .setOptions({ skipTenantScope: true })
          .session(session);
        if (!item) {
          throw new DomainError(ERROR_CODES.ITEM_NOT_FOUND, "Item not found");
        }
        if (!item.familyId || item.familyId.toString() !== famOid.toString()) {
          throw new DomainError(
            ERROR_CODES.RESOURCE_WRONG_FAMILY,
            "Item does not belong to this family"
          );
        }
        if (!nameSnapshot || !String(nameSnapshot).trim()) {
          nameSnapshot = item.name;
        }
      }

      const [doc] = await ShoppingListItem.create(
        [
          {
            shoppingListId: toObjectId(row.shoppingListId),
            itemId: row.itemId ? toObjectId(row.itemId) : null,
            nameSnapshot: String(nameSnapshot).trim(),
            quantity: row.quantity,
            unit: row.unit,
            priority: row.priority || SHOPPING_LIST_ITEM_PRIORITY.MEDIUM,
            note: row.note || "",
            source: row.source || SHOPPING_LIST_ITEM_SOURCE.MANUAL,
          },
        ],
        { session }
      );
      results.push(doc);
    }

    return results;
  });
}

async function populateFromLowStock({
  familyId,
  shoppingListId,
  mergeExisting,
}) {
  const famOid = toObjectId(familyId);
  const listOid = toObjectId(shoppingListId);
  const merge = Boolean(mergeExisting);

  return withTransaction(async (session) => {
    await assertShoppingListInFamily(listOid, famOid, session);

    const lowStocks = await listLowStock(famOid);
    const itemIds = lowStocks.map((stock) => stock.itemId);

    // two lookups for the whole list instead of two per low-stock item
    const items = await Item.find({ _id: { $in: itemIds }, familyId: famOid })
      .select("name")
      .lean()
      .session(session);
    const nameById = new Map(
      items.map((item) => [String(item._id), item.name])
    );
    const existing = await ShoppingListItem.find({
      shoppingListId: listOid,
      itemId: { $in: itemIds },
    })
      .select("itemId")
      .lean()
      .session(session);
    const existingItemIds = new Set(
      existing.map((line) => String(line.itemId))
    );

    const toCreate = [];
    const toMerge = [];
    for (const stock of lowStocks) {
      const qty = suggestedQuantityFromLowStock(
        stock.currentQuantity,
        stock.minThreshold
      );
      if (existingItemIds.has(String(stock.itemId))) {
        if (merge) toMerge.push({ itemId: stock.itemId, qty });
        continue;
      }
      toCreate.push({
        shoppingListId: listOid,
        itemId: stock.itemId,
        nameSnapshot: nameById.get(String(stock.itemId)) || "Item",
        quantity: qty,
        unit: stock.unit,
        priority: SHOPPING_LIST_ITEM_PRIORITY.MEDIUM,
        source: SHOPPING_LIST_ITEM_SOURCE.LOW_STOCK,
      });
    }

    if (toCreate.length > 0) {
      await ShoppingListItem.insertMany(toCreate, { session });
    }
    if (toMerge.length > 0) {
      await ShoppingListItem.bulkWrite(
        toMerge.map(({ itemId, qty }) => ({
          updateOne: {
            filter: { shoppingListId: listOid, itemId },
            update: {
              $inc: { quantity: qty },
              $set: { source: SHOPPING_LIST_ITEM_SOURCE.LOW_STOCK },
            },
          },
        })),
        { session }
      );
    }

    return ShoppingList.findOne({ _id: listOid, familyId: famOid }).session(
      session
    );
  });
}

async function updateList({ familyId, id, name, isArchived }) {
  const famOid = toObjectId(familyId);

  return withTransaction(async (session) => {
    // An archived list can only be edited together with un-archiving it.
    const list = await assertShoppingListInFamily(id, famOid, session, {
      allowArchived: isArchived === false,
    });
    if (name !== undefined) {
      list.name = String(name).trim();
    }
    if (isArchived !== undefined) {
      list.isArchived = Boolean(isArchived);
    }
    await list.save({ session });
    return list;
  });
}

async function deleteList({ familyId, id }) {
  const famOid = toObjectId(familyId);

  return withTransaction(async (session) => {
    await assertShoppingListInFamily(id, famOid, session, {
      allowArchived: true,
    });
    const listOid = toObjectId(id);
    // the list first: a line without a list is an orphan, a list without lines is only empty
    await ShoppingList.deleteOne(
      { _id: listOid, familyId: famOid },
      { session }
    );
    await ShoppingListItem.deleteMany({ shoppingListId: listOid }, { session });
    return true;
  });
}

// Net quantity this line has booked into stock: unchecking reverses exactly
// that, even when the line quantity was edited while it was checked.
async function bookedQuantity(lineId, famOid, session) {
  const [row] = await InventoryMovement.aggregate([
    {
      $match: {
        familyId: famOid,
        shoppingListItemId: lineId,
        reason: INVENTORY_MOVEMENT_REASON.LIST_CHECKOUT,
      },
    },
    { $group: { _id: null, total: { $sum: "$delta" } } },
  ]).session(session);
  return row ? row.total : 0;
}

async function updateItems({ familyId, userId, updates }) {
  const famOid = toObjectId(familyId);

  return withTransaction(async (session) => {
    const results = [];
    for (const u of updates) {
      const line = await ShoppingListItem.findById(u.id).session(session);
      if (!line) {
        throw new DomainError(
          ERROR_CODES.SHOPPING_LIST_ITEM_NOT_FOUND,
          "Shopping list item not found"
        );
      }
      await assertShoppingListInFamily(line.shoppingListId, famOid, session);
      const wasChecked = line.checked;
      if (u.quantity !== undefined) {
        line.quantity = u.quantity;
      }
      if (u.unit !== undefined) {
        line.unit = String(u.unit).trim();
      }
      if (u.priority !== undefined) {
        line.priority = u.priority;
      }
      if (u.note !== undefined) {
        line.note = u.note;
      }
      if (u.checked !== undefined) {
        line.checked = u.checked;
      }

      // Only a real false -> true or true -> false change touches stock, so a
      // repeated call with the same value is a no-op.
      if (line.itemId && u.checked !== undefined && u.checked !== wasChecked) {
        if (u.checked) {
          await applyListCheckout({
            familyId: famOid,
            userId,
            line,
            direction: 1,
            session,
          });
        } else {
          const booked = await bookedQuantity(line._id, famOid, session);
          if (booked > 0) {
            await applyListCheckout({
              familyId: famOid,
              userId,
              line: {
                _id: line._id,
                shoppingListId: line.shoppingListId,
                itemId: line.itemId,
                unit: line.unit,
                quantity: booked,
              },
              direction: -1,
              session,
            });
          }
        }
      }
      await line.save({ session });
      results.push(line);
    }
    return results;
  });
}

async function deleteItems({ familyId, ids }) {
  const famOid = toObjectId(familyId);
  // a repeated id is one line, not a missing one
  const oids = [...new Set(ids.map((x) => toObjectId(x).toString()))].map((x) =>
    toObjectId(x)
  );

  return withTransaction(async (session) => {
    const lines = await ShoppingListItem.find({ _id: { $in: oids } }).session(
      session
    );
    if (lines.length !== oids.length) {
      throw new DomainError(
        ERROR_CODES.SHOPPING_LIST_ITEM_NOT_FOUND,
        "One or more shopping list items not found"
      );
    }
    for (const line of lines) {
      await assertShoppingListInFamily(line.shoppingListId, famOid, session);
    }
    await ShoppingListItem.deleteMany({ _id: { $in: oids } }, { session });
    return true;
  });
}

module.exports = {
  createList,
  addItems,
  populateFromLowStock,
  updateList,
  deleteList,
  updateItems,
  deleteItems,
};
