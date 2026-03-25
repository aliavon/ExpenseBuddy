const { SORT_ORDER } = require("../../../constants/sortOrder");
const { requireFamily } = require("../../../auth");
const mongoose = require("mongoose");

module.exports = async (
  _,
  { filters = {}, pagination, sort = {} },
  context
) => {
  const {
    schemas: { InventoryMovement },
    logger,
  } = context;

  const auth = requireFamily(context);
  const famOid = new mongoose.Types.ObjectId(auth.user.familyId);

  const { itemId, dateFrom, dateTo } = filters;
  const { page, limit } = pagination;
  const { sortBy, sortOrder } = sort;

  const queryFilter = { familyId: famOid };

  if (itemId) {
    queryFilter.itemId = new mongoose.Types.ObjectId(itemId);
  }

  if (dateFrom || dateTo) {
    queryFilter.createdAt = {};
    if (dateFrom) {
      queryFilter.createdAt.$gte = new Date(dateFrom);
    }
    if (dateTo) {
      queryFilter.createdAt.$lte = new Date(dateTo);
    }
  }

  const skip = (page - 1) * limit;

  let sortOptions = {};
  if (sortBy) {
    sortOptions[sortBy] =
      sortOrder && sortOrder.toLowerCase() === SORT_ORDER.ASC ? 1 : -1;
  } else {
    sortOptions = { createdAt: -1 };
  }

  const totalCount = await InventoryMovement.countDocuments(queryFilter);
  const totalPages = Math.ceil(totalCount / limit);
  const nextPage = page < totalPages ? page + 1 : null;

  const items = await InventoryMovement.find(queryFilter)
    .sort(sortOptions)
    .skip(skip)
    .limit(limit);

  logger.info(
    {
      count: items.length,
      userId: auth.user.id,
      familyId: auth.user.familyId,
    },
    "Successfully retrieved inventory movements for family"
  );

  return {
    items,
    pagination: {
      currentPage: page,
      nextPage,
      totalPages,
      totalCount,
    },
  };
};
