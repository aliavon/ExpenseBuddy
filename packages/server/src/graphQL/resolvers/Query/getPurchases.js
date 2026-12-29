const { requireAuth } = require("../../../auth");
const mongoose = require("mongoose");
const ERROR_CODES = require("../../../constants/errorCodes");
const DomainError = require("../../../utils/DomainError");

// About four times the purchases a family records in a year; a wider range is refused rather
// than cut short, because the client sums the rows it receives
const MAX_PURCHASES_PER_QUERY = 20000;

module.exports = async (_, { from, to }, context) => {
  const {
    schemas: { Purchase },
    logger,
  } = context;

  // Require authentication and get family context
  const auth = requireAuth(context);

  const fromDate = new Date(from);
  const toDate = new Date(to);

  // Filter purchases by family and date range
  const filter = {
    date: { $gte: fromDate, $lte: toDate },
  };

  // If user has familyId, filter by family. Otherwise return empty array
  if (auth.user.familyId) {
    filter.familyId = new mongoose.Types.ObjectId(auth.user.familyId);
  } else {
    // User not in family yet - return empty array
    logger.info(
      { userId: auth.user.id },
      "User not in family - returning empty purchases"
    );
    return [];
  }

  const purchases = await Purchase.find(filter)
    .sort({ date: 1 })
    .limit(MAX_PURCHASES_PER_QUERY + 1)
    .lean();

  if (purchases.length > MAX_PURCHASES_PER_QUERY) {
    throw new DomainError(
      ERROR_CODES.PURCHASE_RANGE_TOO_LARGE,
      `More than ${MAX_PURCHASES_PER_QUERY} purchases match; narrow the date range`
    );
  }

  // one batched lookup per distinct item, attached to the rows, so the field resolver
  // does not queue a dataloader call for every purchase
  const uniqueItemIds = [...new Set(purchases.map((p) => String(p.itemId)))];
  const loaded = await Promise.all(
    uniqueItemIds.map((itemId) => context.loaders.itemLoader.load(itemId))
  );
  // plain objects: the same item sits on many rows, and a mongoose document runs its getters
  // for every field of every row
  const itemById = new Map(
    uniqueItemIds.map((itemId, i) => {
      const item = loaded[i];
      return [
        itemId,
        item && {
          id: String(item._id),
          name: item.name,
          category: item.category,
        },
      ];
    })
  );
  for (const purchase of purchases) {
    purchase.item = itemById.get(String(purchase.itemId));
  }

  logger.info(
    {
      count: purchases.length,
      userId: auth.user.id,
      familyId: auth.user.familyId,
    },
    "Successfully retrieved purchases for family"
  );

  return purchases;
};
