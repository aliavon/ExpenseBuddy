module.exports = {
  id: (parent) => parent.id || parent._id,

  date: (parent) => {
    if (parent.date instanceof Date) {
      return parent.date.toISOString();
    }
    if (
      typeof parent.date === "number" ||
      (typeof parent.date === "string" && !isNaN(parent.date))
    ) {
      return new Date(Number(parent.date)).toISOString();
    }
    return parent.date;
  },

  type: async (parent, _, { logger, loaders: { incomeTypeLoader } }) => {
    if (!parent.typeId) {
      return null;
    }

    try {
      const incomeType = await incomeTypeLoader.load(parent.typeId.toString());
      if (!incomeType) {
        logger.error({ parentId: parent.typeId }, "IncomeType not found");
        return null;
      }
      return incomeType;
    } catch (error) {
      logger.error(
        { err: error, parentId: parent.typeId },
        "Error retrieving IncomeType"
      );
      return null;
    }
  },

  contributor: async (parent, _, { logger, loaders: { userLoader } }) => {
    if (!parent.contributorId) {
      return null;
    }

    try {
      const user = await userLoader.load(parent.contributorId.toString());
      if (!user) {
        logger.error({ parentId: parent.contributorId }, "User not found");
        return null;
      }
      return user;
    } catch (error) {
      logger.error(
        { err: error, parentId: parent.contributorId },
        "Error retrieving User"
      );
      return null;
    }
  },
  currency: async (parent, _, { logger, loaders: { currencyLoader } }) => {
    if (!parent.currencyId) {
      return null;
    }

    try {
      const currency = await currencyLoader.load(parent.currencyId.toString());
      if (!currency) {
        logger.error({ parentId: parent.currencyId }, "Currency not found");
        return null;
      }
      return currency;
    } catch (error) {
      logger.error(
        { err: error, parentId: parent.currencyId },
        "Error retrieving Currency"
      );
      return null;
    }
  },
};
