const { requireFamily } = require("../../../auth");
const { addItems } = require("../../../services/shoppingListService");

module.exports = async (_, { items }, context) => {
  const { logger } = context;
  const auth = requireFamily(context);

  const rows = await addItems({
    familyId: auth.user.familyId,
    items,
  });

  logger.info(
    {
      count: rows.length,
      userId: auth.user.id,
      familyId: auth.user.familyId,
    },
    "Successfully added shopping list items"
  );

  return rows;
};
