const { requireFamily } = require("../../../auth");
const { createPurchases } = require("../../../services/purchaseService");

module.exports = async (_, { purchases }, context) => {
  const { logger } = context;

  // Require authentication and family membership
  const auth = requireFamily(context);

  const { purchases: newPurchases } = await createPurchases({
    familyId: auth.user.familyId,
    userId: auth.user.id,
    purchases,
  });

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
