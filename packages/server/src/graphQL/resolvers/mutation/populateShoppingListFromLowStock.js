const { requireFamily } = require("../../../auth");
const {
  populateFromLowStock,
} = require("../../../services/shoppingListService");

module.exports = async (_, { input }, context) => {
  const { logger } = context;
  const auth = requireFamily(context);

  const list = await populateFromLowStock({
    familyId: auth.user.familyId,
    shoppingListId: input.shoppingListId,
    mergeExisting: input.mergeExisting,
  });

  logger.info(
    {
      listId: input.shoppingListId,
      userId: auth.user.id,
      familyId: auth.user.familyId,
      mergeExisting: input.mergeExisting,
    },
    "Successfully populated shopping list from low stock"
  );

  return list;
};
