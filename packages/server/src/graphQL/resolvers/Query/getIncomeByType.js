const { requireFamily } = require("../../../auth");
const mongoose = require("mongoose");
const { withErrorHandling } = require("../error-handling");

const getIncomeByType = async (_, { dateFrom, dateTo }, context) => {
  const {
    schemas: { FamilyIncome, IncomeType },
    logger,
  } = context;

  const auth = requireFamily(context);
  const familyId = new mongoose.Types.ObjectId(auth.user.familyId);

  logger.info("getIncomeByType called", { familyId, dateFrom, dateTo });

  const startDate = new Date(dateFrom);
  const endDate = new Date(dateTo);

  const results = await FamilyIncome.aggregate([
    {
      $match: {
        familyId,
        date: { $gte: startDate, $lte: endDate },
        typeId: { $ne: null },
      },
    },
    {
      $group: {
        _id: "$typeId",
        amount: { $sum: "$amount" },
        count: { $sum: 1 },
      },
    },
    {
      $sort: { amount: -1 },
    },
  ]);

  const total = results.reduce((sum, item) => sum + item.amount, 0);

  const incomeByType = await Promise.all(
    results
      .filter((item) => item._id)
      .map(async (item) => {
        const type = await IncomeType.findOne({
          _id: item._id,
          familyId,
        }).lean();
        if (!type) {
          logger.warn({ typeId: item._id }, "IncomeType not found");
          return null;
        }
        return {
          type,
          amount: item.amount,
          count: item.count,
          percentage: total > 0 ? (item.amount / total) * 100 : 0,
        };
      })
  );

  const filteredResults = incomeByType.filter((item) => item !== null);

  logger.info("getIncomeByType result", { count: filteredResults.length });

  return filteredResults;
};

module.exports = withErrorHandling(getIncomeByType);
