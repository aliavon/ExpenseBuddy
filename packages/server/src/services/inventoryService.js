const mongoose = require("mongoose");
const { INVENTORY_MOVEMENT_REASON } = require("../constants/inventoryEnums");
const ERROR_CODES = require("../constants/errorCodes");
const DomainError = require("../utils/DomainError");
const withTransaction = require("../database/withTransaction");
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

async function assertItemBelongsToFamily(itemId, familyOid, session) {
  // looked up by id alone on purpose: "not found" and "somebody else's" are different
  // errors, and the family is compared right below
  const item = await Item.findById(itemId)
    .setOptions({ skipTenantScope: true })
    .session(session);
  if (!item) {
    throw new DomainError(ERROR_CODES.ITEM_NOT_FOUND, "Item not found");
  }
  if (!item.familyId || item.familyId.toString() !== familyOid.toString()) {
    throw new DomainError(
      ERROR_CODES.RESOURCE_WRONG_FAMILY,
      "Item does not belong to this family"
    );
  }
}

function assertSameFamilyId(docFamilyId, expectedOid) {
  const a = docFamilyId ? docFamilyId.toString() : null;
  const b = expectedOid.toString();
  if (a !== b) {
    throw new DomainError(
      ERROR_CODES.RESOURCE_WRONG_FAMILY,
      "Resource does not belong to this family"
    );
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

  return withTransaction(async (session) => {
    await assertItemBelongsToFamily(itemOid, famOid, session);

    const existing = await InventoryStock.findOne({
      familyId: famOid,
      itemId: itemOid,
    }).session(session);

    if (!existing) {
      const qty =
        currentQuantity !== undefined && currentQuantity !== null
          ? currentQuantity
          : 0;
      const [stock] = await InventoryStock.create(
        [
          {
            familyId: famOid,
            itemId: itemOid,
            currentQuantity: qty,
            unit,
            minThreshold,
            lastAdjustedByUserId: userOid,
          },
        ],
        { session }
      );
      await InventoryMovement.create(
        [
          {
            familyId: famOid,
            itemId: itemOid,
            delta: qty,
            resultingQuantity: qty,
            reason: INVENTORY_MOVEMENT_REASON.INITIAL,
            createdByUserId: userOid,
            note: "",
          },
        ],
        { session }
      );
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
    await existing.save({ session });

    if (nextQty !== oldQty) {
      await InventoryMovement.create(
        [
          {
            familyId: famOid,
            itemId: itemOid,
            delta: nextQty - oldQty,
            resultingQuantity: nextQty,
            reason: INVENTORY_MOVEMENT_REASON.MANUAL_ADJUST,
            createdByUserId: userOid,
            note: "",
          },
        ],
        { session }
      );
    }

    return existing;
  });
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

  return withTransaction(async (session) => {
    const existing = await InventoryStock.findOne({
      familyId: famOid,
      itemId: itemOid,
    }).session(session);

    if (!existing) {
      throw new DomainError(
        ERROR_CODES.INVENTORY_STOCK_NOT_FOUND,
        "Inventory stock not found for this item"
      );
    }

    const newQty = existing.currentQuantity + delta;
    if (newQty < 0) {
      throw new DomainError(
        ERROR_CODES.INVENTORY_NEGATIVE_QUANTITY,
        "Inventory quantity cannot be negative"
      );
    }

    existing.currentQuantity = newQty;
    existing.lastAdjustedByUserId = userOid;
    await existing.save({ session });

    await InventoryMovement.create(
      [
        {
          familyId: famOid,
          itemId: itemOid,
          delta,
          resultingQuantity: newQty,
          reason,
          createdByUserId: userOid,
          note: note || "",
        },
      ],
      { session }
    );

    return existing;
  });
}

async function applyPurchaseToInventory(purchaseId, familyId, userId) {
  const famOid = toObjectId(familyId);
  const userOid = toObjectId(userId);
  const purchaseOid = toObjectId(purchaseId);

  try {
    return await withTransaction(async (session) => {
      const purchase = await Purchase.findById(purchaseOid)
        .setOptions({ skipTenantScope: true })
        .session(session);
      if (!purchase) {
        throw new DomainError(
          ERROR_CODES.PURCHASE_NOT_FOUND,
          "Purchase not found"
        );
      }
      assertSameFamilyId(purchase.familyId, famOid);

      const duplicate = await InventoryMovement.findOne({
        familyId: famOid,
        purchaseId: purchaseOid,
        reason: INVENTORY_MOVEMENT_REASON.PURCHASE,
      }).session(session);

      if (duplicate) {
        return InventoryStock.findOne({
          familyId: famOid,
          itemId: purchase.itemId,
        }).session(session);
      }

      await assertItemBelongsToFamily(purchase.itemId, famOid, session);

      let stock = await InventoryStock.findOne({
        familyId: famOid,
        itemId: purchase.itemId,
      }).session(session);

      let newQty;
      if (!stock) {
        newQty = purchase.quantity;
        [stock] = await InventoryStock.create(
          [
            {
              familyId: famOid,
              itemId: purchase.itemId,
              currentQuantity: newQty,
              unit: purchase.unit,
              minThreshold: 0,
              lastAdjustedByUserId: userOid,
            },
          ],
          { session }
        );
      } else {
        assertSameUnit(stock.unit, purchase.unit);
        newQty = stock.currentQuantity + purchase.quantity;
        stock.currentQuantity = newQty;
        stock.lastAdjustedByUserId = userOid;
        await stock.save({ session });
      }

      await InventoryMovement.create(
        [
          {
            familyId: famOid,
            itemId: purchase.itemId,
            delta: purchase.quantity,
            resultingQuantity: newQty,
            reason: INVENTORY_MOVEMENT_REASON.PURCHASE,
            purchaseId: purchaseOid,
            createdByUserId: userOid,
            note: "",
          },
        ],
        { session }
      );

      return stock;
    });
  } catch (err) {
    // A concurrent call applied the same purchase first: its movement holds the
    // unique (purchaseId, reason) key and this transaction rolled back.
    if (err.code === 11000) {
      const purchase = await Purchase.findOne({
        _id: purchaseOid,
        familyId: famOid,
      });
      return InventoryStock.findOne({
        familyId: famOid,
        itemId: purchase.itemId,
      });
    }
    throw err;
  }
}

// Runs inside the caller's transaction: pass the caller's `session`.
// direction +1 books a checked line into stock, -1 reverses it.
async function applyListCheckout({
  familyId,
  userId,
  line,
  direction,
  session,
}) {
  if (!line.itemId) {
    return null;
  }

  const famOid = toObjectId(familyId);
  const userOid = toObjectId(userId);
  const delta = direction * line.quantity;

  let stock = await InventoryStock.findOne({
    familyId: famOid,
    itemId: line.itemId,
  }).session(session);

  let newQty;
  if (!stock) {
    if (delta < 0) {
      throw new DomainError(
        ERROR_CODES.INVENTORY_STOCK_NOT_FOUND,
        "Inventory stock not found for this item"
      );
    }
    await assertItemBelongsToFamily(line.itemId, famOid, session);
    newQty = delta;
    [stock] = await InventoryStock.create(
      [
        {
          familyId: famOid,
          itemId: line.itemId,
          currentQuantity: newQty,
          unit: line.unit,
          minThreshold: 0,
          lastAdjustedByUserId: userOid,
        },
      ],
      { session }
    );
  } else {
    assertSameUnit(stock.unit, line.unit);
    newQty = stock.currentQuantity + delta;
    if (newQty < 0) {
      throw new DomainError(
        ERROR_CODES.INVENTORY_NEGATIVE_QUANTITY,
        "Inventory quantity cannot be negative"
      );
    }
    stock.currentQuantity = newQty;
    stock.lastAdjustedByUserId = userOid;
    await stock.save({ session });
  }

  await InventoryMovement.create(
    [
      {
        familyId: famOid,
        itemId: line.itemId,
        delta,
        resultingQuantity: newQty,
        reason: INVENTORY_MOVEMENT_REASON.LIST_CHECKOUT,
        shoppingListId: line.shoppingListId,
        shoppingListItemId: line._id,
        createdByUserId: userOid,
        note: "",
      },
    ],
    { session }
  );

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
  applyListCheckout,
  listLowStock,
};
