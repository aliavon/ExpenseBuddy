const { requireFamily } = require("../../../auth");
const { updateList } = require("../../../services/shoppingListService");

module.exports = async (_, { input }, context) => {
  const { logger } = context;
  const auth = requireFamily(context);

  const list = await updateList({
    familyId: auth.user.familyId,
    id: input.id,
    name: input.name,
    isArchived: input.isArchived,
  });

  logger.info(
    {
      listId: input.id,
      userId: auth.user.id,
      familyId: auth.user.familyId,
    },
    "Successfully updated shopping list"
  );

  return list;
};
