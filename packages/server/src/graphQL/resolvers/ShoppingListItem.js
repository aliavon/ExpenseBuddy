module.exports = {
  id: (parent) => parent.id || parent._id,

  shoppingListId: (parent) =>
    parent.shoppingListId
      ? parent.shoppingListId.toString()
      : parent.shoppingListId,

  item: async (parent, _, { logger, loaders: { itemLoader } }) => {
    if (!parent.itemId) {
      return null;
    }
    try {
      return await itemLoader.load(parent.itemId.toString());
    } catch (error) {
      logger.error(
        { err: error, itemId: parent.itemId },
        "Error retrieving item for shopping list line"
      );
      return null;
    }
  },
};
