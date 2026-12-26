const { requireFamily } = require("../../../auth");

module.exports = async (_, __, context) => {
  const {
    schemas: { Purchase },
    logger,
  } = context;
  const auth = requireFamily(context);

  const units = await Purchase.distinct("unit", {
    familyId: auth.user.familyId,
  });
  const filteredUnits = units.filter((unit) => unit && unit.trim() !== "");
  logger.info({ count: filteredUnits.length }, "Successfully retrieved units");
  return filteredUnits;
};
