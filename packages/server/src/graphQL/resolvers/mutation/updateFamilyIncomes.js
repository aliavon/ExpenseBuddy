const { requireFamily } = require("../../../auth");
const mongoose = require("mongoose");

module.exports = async (_, { updates }, context) => {
  const {
    schemas: { FamilyIncome },
    logger,
  } = context;

  const auth = requireFamily(context);

  const bulkOperations = updates.map(({ id, ...fields }) => {
    const updateFields = { ...fields };
    if (updateFields.contributorId) {
      updateFields.contributorId = new mongoose.Types.ObjectId(
        updateFields.contributorId
      );
    }
    if (updateFields.typeId) {
      updateFields.typeId = new mongoose.Types.ObjectId(updateFields.typeId);
    }
    if (updateFields.currencyId) {
      updateFields.currencyId = new mongoose.Types.ObjectId(
        updateFields.currencyId
      );
    }
    if (updateFields.date) {
      updateFields.date = new Date(updateFields.date);
    }

    return {
      updateOne: {
        filter: {
          _id: new mongoose.Types.ObjectId(id),
          familyId: new mongoose.Types.ObjectId(auth.user.familyId),
        },
        update: { $set: updateFields },
      },
    };
  });

  const bulkResult = await FamilyIncome.bulkWrite(bulkOperations);

  const updatedIds = updates.map(({ id }) => new mongoose.Types.ObjectId(id));
  const updatedFamilyIncomes = await FamilyIncome.find({
    _id: { $in: updatedIds },
    familyId: new mongoose.Types.ObjectId(auth.user.familyId),
  });

  logger.info(
    {
      count: updatedFamilyIncomes.length,
      modifiedCount: bulkResult.modifiedCount,
      userId: auth.user.id,
      familyId: auth.user.familyId,
    },
    "Successfully updated family income records"
  );

  return updatedFamilyIncomes;
};
