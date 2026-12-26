const mongoose = require("mongoose");
const { Purchase } = require("../database/schemas");
const DomainError = require("../utils/DomainError");
const { applyPurchaseToInventory } = require("./inventoryService");

function toObjectId(id) {
  return id instanceof mongoose.Types.ObjectId
    ? id
    : new mongoose.Types.ObjectId(id);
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
