const { requireFamily } = require("../../../auth");
const mongoose = require("mongoose");

module.exports = async (_, { updates }, context) => {
  const {
    schemas: { IncomeType },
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

  const bulkResult = await IncomeType.bulkWrite(bulkOperations);

  const updatedIds = updates.map(({ id }) => new mongoose.Types.ObjectId(id));
  const updatedIncomeTypes = await IncomeType.find({
    _id: { $in: updatedIds },
    familyId: new mongoose.Types.ObjectId(auth.user.familyId),
  });

  logger.info(
    {
      count: updatedIncomeTypes.length,
      modifiedCount: bulkResult.modifiedCount,
      userId: auth.user.id,
      familyId: auth.user.familyId,
    },
    "Successfully updated family income types"
  );

  return updatedIncomeTypes;
};
