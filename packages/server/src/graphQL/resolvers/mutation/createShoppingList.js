const { requireFamily } = require("../../../auth");
const { createList } = require("../../../services/shoppingListService");

module.exports = async (_, { input }, context) => {
  const { logger } = context;
  const auth = requireFamily(context);

  const list = await createList({
    familyId: auth.user.familyId,
    userId: auth.user.id,
    name: input.name,
  });

  logger.info(
    {
      listId: list._id.toString(),
      userId: auth.user.id,
      familyId: auth.user.familyId,
    },
    "Successfully created shopping list"
  );

  return list;
};
