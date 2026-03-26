const { requireFamily } = require("../../../auth");
const mongoose = require("mongoose");
const {
  applyPurchaseToInventory,
} = require("../../../services/inventoryService");

module.exports = async (_, { purchases }, context) => {
  const {
    schemas: { Purchase },
    logger,
  } = context;

  // Require authentication and family membership
  const auth = requireFamily(context);

  const applyFlags = purchases.map((p) => Boolean(p.applyToInventory));

  const enrichedPurchases = purchases.map((purchase) => {
    const row = { ...purchase };
    delete row.applyToInventory;
    return {
      ...row,
      familyId: new mongoose.Types.ObjectId(auth.user.familyId),
      createdByUserId: new mongoose.Types.ObjectId(auth.user.id),
    };
  });

  const newPurchases = await Purchase.insertMany(enrichedPurchases);

  for (let i = 0; i < newPurchases.length; i++) {
    if (applyFlags[i]) {
      await applyPurchaseToInventory(
        newPurchases[i]._id.toString(),
        auth.user.familyId,
        auth.user.id
      );
    }
  }

  logger.info(
    {
      count: newPurchases.length,
      userId: auth.user.id,
      familyId: auth.user.familyId,
    },
    "Successfully added purchases for family"
  );

  return newPurchases;
};
