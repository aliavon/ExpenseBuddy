const DataLoader = require("dataloader");
const { IncomeType } = require("../database/schemas");
const logger = require("../logger");

// Loads only the given family's income types: a row that points at another family's type gets null
async function batchIncomeTypes(ids, familyId) {
  if (!familyId) {
    return ids.map(() => null);
  }
  const incomeTypes = await IncomeType.find({ _id: { $in: ids }, familyId });
  logger.debug(
    { batchSize: ids.length, loadedCount: incomeTypes.length },
    "Batch loaded income types"
  );
  const incomeTypeMap = {};
  incomeTypes.forEach((incomeType) => {
    incomeTypeMap[incomeType._id.toString()] = incomeType;
  });
  return ids.map((id) => incomeTypeMap[id.toString()] || null);
}

module.exports = (familyId) =>
  new DataLoader((ids) => batchIncomeTypes(ids, familyId), {
    maxBatchSize: 1000,
    cache: false,
  });
