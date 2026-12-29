const { requireFamily } = require("../../../auth");
const mongoose = require("mongoose");

module.exports = async (_, { id }, context) => {
  const {
    schemas: { ShoppingList },
    logger,
  } = context;

  const auth = requireFamily(context);
  const famOid = new mongoose.Types.ObjectId(auth.user.familyId);

  // another family's list is indistinguishable from a missing one
  const list = await ShoppingList.findOne({ _id: id, familyId: famOid });
  if (!list) {
    return null;
  }

  logger.info(
    { listId: id, userId: auth.user.id, familyId: auth.user.familyId },
    "Successfully retrieved shopping list"
  );

  return list;
};
