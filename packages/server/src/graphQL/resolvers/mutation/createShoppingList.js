const { requireFamily, getUserId } = require("../../../auth");
const { createList } = require("../../../services/shoppingListService");

module.exports = async (_, { input }, context) => {
  const { logger } = context;
  const auth = requireFamily(context);
  const userId = getUserId(context).toString();

  const list = await createList({
    familyId: auth.user.familyId,
    userId,
    name: input.name,
  });

  logger.info(
    {
      listId: list._id.toString(),
      userId,
      familyId: auth.user.familyId,
    },
    "Successfully created shopping list"
  );

  return list;
};
