const { requireFamily } = require("../../../auth");
const { deleteItems } = require("../../../services/shoppingListService");

module.exports = async (_, { ids }, context) => {
  const { logger } = context;
  const auth = requireFamily(context);

  await deleteItems({
    familyId: auth.user.familyId,
    ids,
  });

  logger.info(
    {
      count: ids.length,
      userId: auth.user.id,
      familyId: auth.user.familyId,
    },
    "Successfully deleted shopping list items"
  );

  return true;
};
