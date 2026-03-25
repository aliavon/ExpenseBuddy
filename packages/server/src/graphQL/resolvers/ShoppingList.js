module.exports = {
  id: (parent) => parent.id || parent._id,

  familyId: (parent) => (parent.familyId ? parent.familyId.toString() : null),

  updatedAt: (parent) => {
    if (parent.updatedAt instanceof Date) {
      return parent.updatedAt.toISOString();
    }
    return parent.updatedAt;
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
        "Error retrieving createdBy for shopping list"
      );
      return null;
    }
  },

  items: async (parent, _, { schemas: { ShoppingListItem } }) => {
    if (Array.isArray(parent.items) && parent.items.length > 0) {
      return parent.items;
    }
    return ShoppingListItem.find({ shoppingListId: parent._id }).sort({
      _id: 1,
    });
  },
};
