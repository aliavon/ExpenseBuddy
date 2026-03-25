const { SORT_ORDER } = require("../../../constants/sortOrder");
const { requireFamily } = require("../../../auth");
const mongoose = require("mongoose");

module.exports = async (
  _,
  { filters = {}, pagination, sort = {} },
  context
) => {
  const {
    schemas: { InventoryStock, Item },
    logger,
  } = context;

  const auth = requireFamily(context);
  const famOid = new mongoose.Types.ObjectId(auth.user.familyId);

  const { lowStockOnly, itemId, category } = filters;
  const { page, limit } = pagination;
  const { sortBy, sortOrder } = sort;

  const queryFilter = { familyId: famOid };

  if (lowStockOnly) {
    queryFilter.$expr = { $lte: ["$currentQuantity", "$minThreshold"] };
  }

  const categoryTrimmed =
    category !== undefined && category !== null && String(category).trim()
      ? String(category).trim()
      : null;

  if (categoryTrimmed) {
    const itemsInCategory = await Item.find({
      familyId: famOid,
      category: categoryTrimmed,
    })
      .select("_id")
      .lean();
    const ids = itemsInCategory.map((i) => i._id);
    if (itemId) {
      const wanted = new mongoose.Types.ObjectId(itemId);
      queryFilter.itemId = ids.some((id) => id.equals(wanted))
        ? wanted
        : { $in: [] };
    } else {
      queryFilter.itemId = { $in: ids };
    }
  } else if (itemId) {
    queryFilter.itemId = new mongoose.Types.ObjectId(itemId);
  }

  const skip = (page - 1) * limit;

  let sortOptions = {};
  if (sortBy) {
    sortOptions[sortBy] =
      sortOrder && sortOrder.toLowerCase() === SORT_ORDER.ASC ? 1 : -1;
  } else {
    sortOptions = { updatedAt: -1 };
  }

  const totalCount = await InventoryStock.countDocuments(queryFilter);
  const totalPages = Math.ceil(totalCount / limit);
  const nextPage = page < totalPages ? page + 1 : null;

  const items = await InventoryStock.find(queryFilter)
    .sort(sortOptions)
    .skip(skip)
    .limit(limit);

  logger.info(
    {
      count: items.length,
      userId: auth.user.id,
      familyId: auth.user.familyId,
    },
    "Successfully retrieved inventory stocks for family"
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
