const { requireFamily } = require("../../../auth");
const mongoose = require("mongoose");

module.exports = async (_, __, context) => {
  const {
    schemas: { ShoppingList },
    logger,
  } = context;

  const auth = requireFamily(context);
  const famOid = new mongoose.Types.ObjectId(auth.user.familyId);

  const lists = await ShoppingList.find({ familyId: famOid }).sort({
    updatedAt: -1,
  });

  logger.info(
    {
      count: lists.length,
      userId: auth.user.id,
      familyId: auth.user.familyId,
    },
    "Successfully retrieved shopping lists for family"
  );

  return lists;
};
