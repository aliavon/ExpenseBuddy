const { requireFamily } = require("../../../auth");
const mongoose = require("mongoose");

module.exports = async (_, { updates }, context) => {
  const {
    schemas: { Purchase },
    logger,
  } = context;

  const auth = requireFamily(context);

  const bulkOperations = updates.map((update) => {
    const { id, ...fields } = update;
    return {
      updateOne: {
        filter: {
          _id: new mongoose.Types.ObjectId(id),
          familyId: new mongoose.Types.ObjectId(auth.user.familyId),
        },
        update: { $set: fields },
      },
    };
  });

  const bulkResult = await Purchase.bulkWrite(bulkOperations);

  const updatedIds = updates.map(({ id }) => new mongoose.Types.ObjectId(id));
  const updatedPurchases = await Purchase.find({
    _id: { $in: updatedIds },
    familyId: new mongoose.Types.ObjectId(auth.user.familyId),
  });

  logger.info(
    {
      count: updatedPurchases.length,
      modifiedCount: bulkResult.modifiedCount,
      userId: auth.user.id,
      familyId: auth.user.familyId,
    },
    "Successfully updated family purchases"
  );

  return updatedPurchases;
};
