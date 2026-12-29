const DataLoader = require("dataloader");

const { Item } = require("../database/schemas");
const logger = require("../logger");

// Loads only the given family's items: a row that points at another family's item gets null
async function batchItems(ids, familyId) {
  if (!familyId) {
    return ids.map(() => null);
  }
  const items = await Item.find({ _id: { $in: ids }, familyId });
  logger.debug(
    { batchSize: ids.length, loadedCount: items.length },
    "Batch loaded items"
  );

  const itemMap = {};
  items.forEach((item) => {
    itemMap[item._id.toString()] = item;
  });
  return ids.map((id) => itemMap[id.toString()] || null);
}

module.exports = (familyId) =>
  new DataLoader((ids) => batchItems(ids, familyId), {
    maxBatchSize: 1000,
    cache: false,
  });
