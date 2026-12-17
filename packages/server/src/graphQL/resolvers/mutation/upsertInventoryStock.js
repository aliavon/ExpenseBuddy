const { requireFamily } = require("../../../auth");
const { upsertStockForFamily } = require("../../../services/inventoryService");

module.exports = async (_, { input }, context) => {
  const { logger } = context;
  const auth = requireFamily(context);

  const stock = await upsertStockForFamily({
    familyId: auth.user.familyId,
    userId: auth.user.id,
    itemId: input.itemId,
    unit: input.unit,
    minThreshold: input.minThreshold,
    currentQuantity: input.currentQuantity,
  });

  logger.info(
    {
      userId: auth.user.id,
      familyId: auth.user.familyId,
      itemId: input.itemId,
    },
    "Successfully upserted inventory stock"
  );

  return stock;
};
