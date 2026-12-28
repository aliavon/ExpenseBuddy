const mongoose = require("mongoose");
const { Purchase, Item } = require("../database/schemas");
const ERROR_CODES = require("../constants/errorCodes");
const DomainError = require("../utils/DomainError");
const { applyPurchaseToInventory } = require("./inventoryService");

function toObjectId(id) {
  return id instanceof mongoose.Types.ObjectId
    ? id
    : new mongoose.Types.ObjectId(id);
}

// Refuses the whole batch before anything is written when a row names an item that does not
// exist or belongs to another family.
async function assertItemsBelongToFamily(purchases, familyOid) {
  const ids = [...new Set(purchases.map((p) => String(p.itemId)))];
  const found = await Item.find({ _id: { $in: ids } })
    .setOptions({ skipTenantScope: true })
    .select("familyId")
    .lean();
  const byId = new Map(found.map((item) => [String(item._id), item]));
  for (const id of ids) {
    const item = byId.get(id);
    if (!item) {
      throw new DomainError(ERROR_CODES.ITEM_NOT_FOUND, "Item not found");
    }
    if (!item.familyId || String(item.familyId) !== String(familyOid)) {
      throw new DomainError(
        ERROR_CODES.RESOURCE_WRONG_FAMILY,
        "Item does not belong to this family"
      );
    }
  }
}

/**
 * The one place purchases are written for a family: both the GraphQL mutation and the Telegram
 * bot go through it, so the family and the author are set here and a row flagged
 * applyToInventory reaches stock the same way from either.
 *
 * onInventoryError "throw" (GraphQL): a failed stock update fails the call after the purchases
 * are stored. "collect" (Telegram): a business refusal of the stock update (for example a
 * different unit) is returned in `outcomes`, the purchase stays, and the caller reports it.
 * Applying is idempotent per purchase, so repeating it never books the quantity twice.
 */
async function createPurchases({
  familyId,
  userId,
  purchases,
  onInventoryError = "throw",
}) {
  const familyOid = toObjectId(familyId);
  const userOid = toObjectId(userId);

  await assertItemsBelongToFamily(purchases, familyOid);

  const applyFlags = purchases.map((p) => Boolean(p.applyToInventory));
  const rows = purchases.map((purchase) => {
    const row = { ...purchase };
    delete row.applyToInventory;
    return { ...row, familyId: familyOid, createdByUserId: userOid };
  });

  const stored = await Purchase.insertMany(rows);

  const outcomes = [];
  for (let i = 0; i < stored.length; i += 1) {
    if (!applyFlags[i]) {
      outcomes.push({ applied: false });
      continue;
    }
    try {
      await applyPurchaseToInventory(
        stored[i]._id.toString(),
        familyOid,
        userOid
      );
      outcomes.push({ applied: true });
    } catch (error) {
      if (onInventoryError === "collect" && error instanceof DomainError) {
        outcomes.push({ applied: false, error });
      } else {
        throw error;
      }
    }
  }

  return { purchases: stored, outcomes };
}

module.exports = { createPurchases };
