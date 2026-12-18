const { requireFamily } = require("../../../auth");
const { updateItems } = require("../../../services/shoppingListService");

module.exports = async (_, { updates }, context) => {
  const { logger } = context;
  const auth = requireFamily(context);

  const rows = await updateItems({
    familyId: auth.user.familyId,
    userId: auth.user.id,
    updates,
  });

  logger.info(
    {
      count: rows.length,
      userId: auth.user.id,
      familyId: auth.user.familyId,
    },
    "Successfully updated shopping list items"
  );

  return rows;
};
