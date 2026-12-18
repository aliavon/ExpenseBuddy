const { requireFamily } = require("../../../auth");
const { updateItems } = require("../../../services/shoppingListService");

module.exports = async (_, { updates }, context) => {
  const { logger } = context;
  const auth = requireFamily(context);

  const rows = await updateItems({
    familyId: auth.user.familyId,
    // .lean() users from the auth context can lack `id`; stock movements need a real user id
    userId: auth.user.id || auth.user._id,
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
