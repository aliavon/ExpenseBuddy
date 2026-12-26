const { GraphQLError } = require("graphql");
const ERROR_CODES = require("../../../constants/errorCodes");
const { requireSystemAdmin } = require("../../../auth/systemAdmin");
const mongoose = require("mongoose");

module.exports = async (_, { ids }, context) => {
  const {
    schemas: { Currency, Family, FamilyIncome },
    logger,
  } = context;

  // Currencies are global data shared by every family
  const auth = requireSystemAdmin(context);

  const objectIds = ids.map((id) => new mongoose.Types.ObjectId(id));

  // Check if any of these currencies are in use by any family
  const [usedByFamilies, usedByIncomes] = await Promise.all([
    Family.countDocuments({ currency: { $in: objectIds } }),
    FamilyIncome.countDocuments({ currencyId: { $in: objectIds } }),
  ]);
  const usedCount = usedByFamilies + usedByIncomes;

  if (usedCount > 0) {
    throw new GraphQLError(
      "One or more currencies are in use and cannot be deleted.",
      { extensions: { code: ERROR_CODES.CURRENCY_IN_USE } }
    );
  }

  const deleteResult = await Currency.deleteMany({ _id: { $in: objectIds } });

  logger.info(
    {
      requestedCount: ids.length,
      deletedCount: deleteResult.deletedCount,
      userId: auth.user.id,
    },
    "Successfully deleted currencies"
  );

  return ids;
};
