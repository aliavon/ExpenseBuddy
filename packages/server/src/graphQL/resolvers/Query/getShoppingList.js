const { requireFamily } = require("../../../auth");
const mongoose = require("mongoose");

module.exports = async (_, { id }, context) => {
  const {
    schemas: { ShoppingList },
    logger,
  } = context;

  const auth = requireFamily(context);
  const famOid = new mongoose.Types.ObjectId(auth.user.familyId);

  const list = await ShoppingList.findById(id);
  if (!list) {
    return null;
  }
  if (!list.familyId || list.familyId.toString() !== famOid.toString()) {
    throw new Error("Shopping list does not belong to this family");
  }

  logger.info(
    { listId: id, userId: auth.user.id, familyId: auth.user.familyId },
    "Successfully retrieved shopping list"
  );

  return list;
};
