const mongoose = require("mongoose");
const { ShoppingList, ShoppingListItem, Item } = require("../database/schemas");
const {
  SHOPPING_LIST_ITEM_SOURCE,
  SHOPPING_LIST_ITEM_PRIORITY,
} = require("../constants/inventoryEnums");
const { suggestedQuantityFromLowStock } = require("../utils/inventoryUtils");
const { listLowStock } = require("./inventoryService");

function toObjectId(id) {
  if (id instanceof mongoose.Types.ObjectId) {
    return id;
  }
  return new mongoose.Types.ObjectId(id);
}

async function assertShoppingListInFamily(shoppingListId, familyOid) {
  const list = await ShoppingList.findById(shoppingListId);
  if (!list) {
    throw new Error("Shopping list not found");
  }
  if (!list.familyId || list.familyId.toString() !== familyOid.toString()) {
    throw new Error("Shopping list does not belong to this family");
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

async function addItems({ familyId, items }) {
  const famOid = toObjectId(familyId);

  const results = [];
  for (const row of items) {
    await assertShoppingListInFamily(row.shoppingListId, famOid);

    let nameSnapshot = row.nameSnapshot;
    if (row.itemId) {
      const item = await Item.findById(row.itemId);
      if (!item) {
        throw new Error("Item not found");
      }
      if (!item.familyId || item.familyId.toString() !== famOid.toString()) {
        throw new Error("Item does not belong to this family");
      }
      if (!nameSnapshot || !String(nameSnapshot).trim()) {
        nameSnapshot = item.name;
      }
    }

    const doc = await ShoppingListItem.create({
      shoppingListId: toObjectId(row.shoppingListId),
      itemId: row.itemId ? toObjectId(row.itemId) : null,
      nameSnapshot: String(nameSnapshot).trim(),
      quantity: row.quantity,
      unit: row.unit,
      priority: row.priority || SHOPPING_LIST_ITEM_PRIORITY.MEDIUM,
      note: row.note || "",
      source: row.source || SHOPPING_LIST_ITEM_SOURCE.MANUAL,
    });
    results.push(doc);
  }

  return results;
}

async function populateFromLowStock({
  familyId,
  shoppingListId,
  mergeExisting,
}) {
  const famOid = toObjectId(familyId);

  await assertShoppingListInFamily(shoppingListId, famOid);
  const listOid = toObjectId(shoppingListId);

  const lowStocks = await listLowStock(famOid);
  const merge = Boolean(mergeExisting);

  for (const stock of lowStocks) {
    const item = await Item.findById(stock.itemId);
    const nameSnapshot = item ? item.name : "Item";
    const qty = suggestedQuantityFromLowStock(
      stock.currentQuantity,
      stock.minThreshold
    );

    if (merge) {
      const existing = await ShoppingListItem.findOne({
        shoppingListId: listOid,
        itemId: stock.itemId,
      });
      if (existing) {
        existing.quantity += qty;
        existing.source = SHOPPING_LIST_ITEM_SOURCE.LOW_STOCK;
        await existing.save();
        continue;
      }
    } else {
      const exists = await ShoppingListItem.exists({
        shoppingListId: listOid,
        itemId: stock.itemId,
      });
      if (exists) {
        continue;
      }
    }

    await ShoppingListItem.create({
      shoppingListId: listOid,
      itemId: stock.itemId,
      nameSnapshot,
      quantity: qty,
      unit: stock.unit,
      priority: SHOPPING_LIST_ITEM_PRIORITY.MEDIUM,
      source: SHOPPING_LIST_ITEM_SOURCE.LOW_STOCK,
    });
  }

  return ShoppingList.findById(listOid);
}

async function updateList({ familyId, id, name, isArchived }) {
  const famOid = toObjectId(familyId);
  const list = await assertShoppingListInFamily(id, famOid);
  if (name !== undefined) {
    list.name = String(name).trim();
  }
  if (isArchived !== undefined) {
    list.isArchived = Boolean(isArchived);
  }
  await list.save();
  return list;
}

async function deleteList({ familyId, id }) {
  const famOid = toObjectId(familyId);
  await assertShoppingListInFamily(id, famOid);
  const listOid = toObjectId(id);
  await ShoppingListItem.deleteMany({ shoppingListId: listOid });
  await ShoppingList.deleteOne({ _id: listOid });
  return true;
}

async function updateItems({ familyId, updates }) {
  const famOid = toObjectId(familyId);
  const results = [];
  for (const u of updates) {
    const line = await ShoppingListItem.findById(u.id);
    if (!line) {
      throw new Error("Shopping list item not found");
    }
    await assertShoppingListInFamily(line.shoppingListId, famOid);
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
    await line.save();
    results.push(line);
  }
  return results;
}

async function deleteItems({ familyId, ids }) {
  const famOid = toObjectId(familyId);
  const oids = ids.map((x) => toObjectId(x));
  const lines = await ShoppingListItem.find({ _id: { $in: oids } });
  if (lines.length !== oids.length) {
    throw new Error("One or more shopping list items not found");
  }
  for (const line of lines) {
    await assertShoppingListInFamily(line.shoppingListId, famOid);
  }
  await ShoppingListItem.deleteMany({ _id: { $in: oids } });
  return true;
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
