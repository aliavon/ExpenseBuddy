const { requireFamily } = require("../../../auth");
const {
  applyPurchaseToInventory: applyPurchase,
} = require("../../../services/inventoryService");

module.exports = async (_, { purchaseId }, context) => {
  const { logger } = context;
  const auth = requireFamily(context);

  const stock = await applyPurchase(
    purchaseId,
    auth.user.familyId,
    auth.user.id
  );

  logger.info(
    {
      purchaseId,
      userId: auth.user.id,
      familyId: auth.user.familyId,
    },
    "Successfully applied purchase to inventory"
  );

  return stock;
};
