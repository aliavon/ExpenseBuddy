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

module.exports = {
  createList,
  addItems,
  populateFromLowStock,
};
