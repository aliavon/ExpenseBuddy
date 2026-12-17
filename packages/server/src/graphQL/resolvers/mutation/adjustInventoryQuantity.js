const { requireFamily } = require("../../../auth");
const { adjustQuantity } = require("../../../services/inventoryService");

module.exports = async (_, { input }, context) => {
  const { logger } = context;
  const auth = requireFamily(context);

  const stock = await adjustQuantity({
    familyId: auth.user.familyId,
    userId: auth.user.id,
    itemId: input.itemId,
    delta: input.delta,
    reason: input.reason,
    note: input.note,
  });

  logger.info(
    {
      userId: auth.user.id,
      familyId: auth.user.familyId,
      itemId: input.itemId,
      delta: input.delta,
    },
    "Successfully adjusted inventory quantity"
  );

  return stock;
};
