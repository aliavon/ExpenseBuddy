const mongoose = require("mongoose");
const { INVENTORY_MOVEMENT_REASON } = require("../constants/inventoryEnums");
const {
  InventoryStock,
  InventoryMovement,
  Item,
  Purchase,
} = require("../database/schemas");
const { assertSameUnit } = require("../utils/inventoryUtils");

function toObjectId(id) {
  if (id instanceof mongoose.Types.ObjectId) {
    return id;
  }
  return new mongoose.Types.ObjectId(id);
}

async function assertItemBelongsToFamily(itemId, familyOid) {
  const item = await Item.findById(itemId);
  if (!item) {
    throw new Error("Item not found");
  }
  if (!item.familyId || item.familyId.toString() !== familyOid.toString()) {
    throw new Error("Item does not belong to this family");
  }
}

function assertSameFamilyId(docFamilyId, expectedOid) {
  const a = docFamilyId ? docFamilyId.toString() : null;
  const b = expectedOid.toString();
  if (a !== b) {
    throw new Error("Resource does not belong to this family");
  }
}

async function upsertStockForFamily({
  familyId,
  userId,
  itemId,
  unit,
  minThreshold,
  currentQuantity,
}) {
  const famOid = toObjectId(familyId);
  const itemOid = toObjectId(itemId);
  const userOid = toObjectId(userId);

  await assertItemBelongsToFamily(itemOid, famOid);

  const existing = await InventoryStock.findOne({
    familyId: famOid,
    itemId: itemOid,
  });

  if (!existing) {
    const qty =
      currentQuantity !== undefined && currentQuantity !== null
        ? currentQuantity
        : 0;
    const stock = await InventoryStock.create({
      familyId: famOid,
      itemId: itemOid,
      currentQuantity: qty,
      unit,
      minThreshold,
      lastAdjustedByUserId: userOid,
    });
    await InventoryMovement.create({
      familyId: famOid,
      itemId: itemOid,
      delta: qty,
      resultingQuantity: qty,
      reason: INVENTORY_MOVEMENT_REASON.INITIAL,
      createdByUserId: userOid,
      note: "",
    });
    return stock;
  }

  const oldQty = existing.currentQuantity;
  const nextQty =
    currentQuantity !== undefined && currentQuantity !== null
      ? currentQuantity
      : oldQty;

  existing.unit = unit;
  existing.minThreshold = minThreshold;
  existing.lastAdjustedByUserId = userOid;
  existing.currentQuantity = nextQty;
  await existing.save();

  if (nextQty !== oldQty) {
    await InventoryMovement.create({
      familyId: famOid,
      itemId: itemOid,
      delta: nextQty - oldQty,
      resultingQuantity: nextQty,
      reason: INVENTORY_MOVEMENT_REASON.MANUAL_ADJUST,
      createdByUserId: userOid,
      note: "",
    });
  }

  return existing;
}

async function adjustQuantity({
  familyId,
  userId,
  itemId,
  delta,
  reason,
  note,
}) {
  const famOid = toObjectId(familyId);
  const itemOid = toObjectId(itemId);
  const userOid = toObjectId(userId);

  const existing = await InventoryStock.findOne({
    familyId: famOid,
    itemId: itemOid,
  });

  if (!existing) {
    throw new Error("Inventory stock not found for this item");
  }

  const newQty = existing.currentQuantity + delta;
  if (newQty < 0) {
    throw new Error("Inventory quantity cannot be negative");
  }

  existing.currentQuantity = newQty;
  existing.lastAdjustedByUserId = userOid;
  await existing.save();

  await InventoryMovement.create({
    familyId: famOid,
    itemId: itemOid,
    delta,
    resultingQuantity: newQty,
    reason,
    createdByUserId: userOid,
    note: note || "",
  });

  return existing;
}

async function applyPurchaseToInventory(purchaseId, familyId, userId) {
  const famOid = toObjectId(familyId);
  const userOid = toObjectId(userId);
  const purchaseOid = toObjectId(purchaseId);

  const purchase = await Purchase.findById(purchaseOid);
  if (!purchase) {
    throw new Error("Purchase not found");
  }
  assertSameFamilyId(purchase.familyId, famOid);

  const duplicate = await InventoryMovement.findOne({
    purchaseId: purchaseOid,
    reason: INVENTORY_MOVEMENT_REASON.PURCHASE,
  });

  if (duplicate) {
    return InventoryStock.findOne({
      familyId: famOid,
      itemId: purchase.itemId,
    });
  }

  await assertItemBelongsToFamily(purchase.itemId, famOid);

  let stock = await InventoryStock.findOne({
    familyId: famOid,
    itemId: purchase.itemId,
  });

  if (!stock) {
    stock = await InventoryStock.create({
      familyId: famOid,
      itemId: purchase.itemId,
      currentQuantity: purchase.quantity,
      unit: purchase.unit,
      minThreshold: 0,
      lastAdjustedByUserId: userOid,
    });
    await InventoryMovement.create({
      familyId: famOid,
      itemId: purchase.itemId,
      delta: purchase.quantity,
      resultingQuantity: purchase.quantity,
      reason: INVENTORY_MOVEMENT_REASON.PURCHASE,
      purchaseId: purchaseOid,
      createdByUserId: userOid,
      note: "",
    });
    return stock;
  }

  assertSameUnit(stock.unit, purchase.unit);
  const newQty = stock.currentQuantity + purchase.quantity;
  stock.currentQuantity = newQty;
  stock.lastAdjustedByUserId = userOid;
  await stock.save();

  try {
    await InventoryMovement.create({
      familyId: famOid,
      itemId: purchase.itemId,
      delta: purchase.quantity,
      resultingQuantity: newQty,
      reason: INVENTORY_MOVEMENT_REASON.PURCHASE,
      purchaseId: purchaseOid,
      createdByUserId: userOid,
      note: "",
    });
  } catch (err) {
    if (err.code === 11000) {
      return InventoryStock.findOne({
        familyId: famOid,
        itemId: purchase.itemId,
      });
    }
    throw err;
  }

  return stock;
}

async function listLowStock(familyId) {
  const famOid = toObjectId(familyId);
  return InventoryStock.find({
    familyId: famOid,
    $expr: { $lte: ["$currentQuantity", "$minThreshold"] },
  }).lean();
}

module.exports = {
  upsertStockForFamily,
  adjustQuantity,
  applyPurchaseToInventory,
  listLowStock,
};
