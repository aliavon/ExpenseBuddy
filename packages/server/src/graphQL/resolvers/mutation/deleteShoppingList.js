const { requireFamily } = require("../../../auth");
const { deleteList } = require("../../../services/shoppingListService");

module.exports = async (_, { id }, context) => {
  const { logger } = context;
  const auth = requireFamily(context);

  await deleteList({
    familyId: auth.user.familyId,
    id,
  });

  logger.info(
    {
      listId: id,
      userId: auth.user.id,
      familyId: auth.user.familyId,
    },
    "Successfully deleted shopping list"
  );

  return true;
};
