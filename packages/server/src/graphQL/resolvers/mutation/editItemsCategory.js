const { requireFamily } = require("../../../auth");
const mongoose = require("mongoose");

module.exports = async (_, { names, newCategory }, context) => {
  const {
    schemas: { Item },
    logger,
  } = context;

  const auth = requireFamily(context);

  const updateResult = await Item.updateMany(
    {
      name: { $in: names },
      familyId: new mongoose.Types.ObjectId(auth.user.familyId),
    },
    { $set: { category: newCategory } }
  );

  const updatedItems = await Item.find({
    name: { $in: names },
    familyId: new mongoose.Types.ObjectId(auth.user.familyId),
  });

  logger.info(
    {
      count: updatedItems.length,
      modifiedCount: updateResult.modifiedCount,
      userId: auth.user.id,
      familyId: auth.user.familyId,
    },
    "Successfully updated family items category"
  );

  return updatedItems;
};
