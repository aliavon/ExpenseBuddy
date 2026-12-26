const { requireSystemAdmin } = require("../../../auth/systemAdmin");

module.exports = async (_, { currencies }, context) => {
  const {
    schemas: { Currency },
    logger,
  } = context;

  // Currencies are global data shared by every family
  const auth = requireSystemAdmin(context);

  const newCurrencies = await Currency.insertMany(currencies);

  logger.info(
    {
      count: newCurrencies.length,
      userId: auth.user.id,
    },
    "Successfully added currencies"
  );

  return newCurrencies;
};
