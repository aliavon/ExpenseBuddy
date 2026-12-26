const { GraphQLError } = require("graphql");
const ERROR_CODES = require("../../constants/errorCodes");

module.exports = {
  id: (parent) => parent.id || parent._id,

  createdAt: (parent) => {
    if (parent.createdAt instanceof Date) {
      return parent.createdAt.toISOString();
    }
    return parent.createdAt;
  },

  item: async (parent, _, { logger, loaders: { itemLoader } }) => {
    try {
      const item = await itemLoader.load(parent.itemId.toString());
      if (!item) {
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
        "Error retrieving item for movement"
      );
      throw new GraphQLError(
        "Failed to retrieve item. Please try again later.",
        {
          extensions: {
            code: ERROR_CODES.GET_ITEM_ERROR,
            detailedMessage: error.message,
          },
        }
      );
    }
  },

  purchase: async (parent, _, { schemas: { Purchase }, logger }) => {
    if (!parent.purchaseId) {
      return null;
    }
    try {
      return await Purchase.findOne({
        _id: parent.purchaseId,
        familyId: parent.familyId,
      });
    } catch (error) {
      logger.error(
        { err: error, purchaseId: parent.purchaseId },
        "Error retrieving purchase for movement"
      );
      return null;
    }
  },

  shoppingList: async (parent, _, { schemas: { ShoppingList }, logger }) => {
    if (!parent.shoppingListId) {
      return null;
    }
    try {
      return await ShoppingList.findOne({
        _id: parent.shoppingListId,
        familyId: parent.familyId,
      });
    } catch (error) {
      logger.error(
        { err: error, shoppingListId: parent.shoppingListId },
        "Error retrieving shopping list for movement"
      );
      return null;
    }
  },

  createdBy: async (parent, _, { logger, loaders: { userLoader } }) => {
    if (!parent.createdByUserId) {
      return null;
    }
    try {
      return await userLoader.load(parent.createdByUserId.toString());
    } catch (error) {
      logger.error(
        { err: error, userId: parent.createdByUserId },
        "Error retrieving user for movement"
      );
      return null;
    }
  },
};
