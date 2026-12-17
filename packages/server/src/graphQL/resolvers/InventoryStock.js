const { GraphQLError } = require("graphql");
const ERROR_CODES = require("../../constants/errorCodes");
const { isLowStock } = require("../../utils/inventoryUtils");

module.exports = {
  id: (parent) => parent.id || parent._id,

  familyId: (parent) => (parent.familyId ? parent.familyId.toString() : null),

  updatedAt: (parent) => {
    if (parent.updatedAt instanceof Date) {
      return parent.updatedAt.toISOString();
    }
    return parent.updatedAt;
  },

  isLowStock: (parent) =>
    isLowStock(parent.currentQuantity, parent.minThreshold),

  item: async (parent, _, { logger, loaders: { itemLoader } }) => {
    try {
      const item = await itemLoader.load(parent.itemId.toString());
      if (!item) {
        logger.error({ parentId: parent.itemId }, "Item not found");
        throw new GraphQLError(`Item not found for id ${parent.itemId}`, {
          extensions: { code: ERROR_CODES.ITEM_NOT_FOUND },
        });
      }
      return item;
    } catch (error) {
      if (error instanceof GraphQLError) {
        throw error;
      }
      logger.error(
        { err: error, parentId: parent.itemId },
        "Error retrieving item"
      );
      throw new GraphQLError(
        "Failed to retrieve item. Please try again later.",
        {
          extensions: {
            code: error.extensions?.code || ERROR_CODES.GET_ITEM_ERROR,
            detailedMessage: error.message,
          },
        }
      );
    }
  },

  lastAdjustedBy: async (parent, _, { logger, loaders: { userLoader } }) => {
    if (!parent.lastAdjustedByUserId) {
      return null;
    }
    try {
      return await userLoader.load(parent.lastAdjustedByUserId.toString());
    } catch (error) {
      logger.error(
        { err: error, userId: parent.lastAdjustedByUserId },
        "Error retrieving user for lastAdjustedBy"
      );
      return null;
    }
  },
};
