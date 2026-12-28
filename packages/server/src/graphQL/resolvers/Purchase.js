const { GraphQLError } = require("graphql");
const ERROR_CODES = require("../../constants/errorCodes");

module.exports = {
  // getPurchases returns lean documents, which carry _id but not the id virtual
  id: (parent) => String(parent.id ?? parent._id),
  // getPurchases attaches the item to every row; returning it synchronously keeps graphql-js from
  // creating a promise per row
  item: (parent, args, context) => parent.item || loadItem(parent, context),
};

async function loadItem(parent, { logger, loaders: { itemLoader } }) {
  try {
    const item = await itemLoader.load(parent.itemId);

    if (!item) {
      logger.error({ parentId: parent.itemId }, "Item not found");
      throw new GraphQLError(`Item not found for id ${parent.itemId}`, {
        extensions: {
          code: ERROR_CODES.ITEM_NOT_FOUND,
        },
      });
    }

    return item;
  } catch (error) {
    logger.error(
      { err: error, parentId: parent.itemId },
      "Error retrieving item"
    );
    throw new GraphQLError("Failed to retrieve item. Please try again later.", {
      extensions: {
        code: error.extensions?.code || ERROR_CODES.GET_ITEM_ERROR,
        detailedMessage: error.message,
      },
    });
  }
}
