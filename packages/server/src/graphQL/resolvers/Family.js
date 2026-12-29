const { User } = require("../../database/schemas");

const Family = {
  id: (family) => {
    return family.id || family._id;
  },

  owner: async (family, _, { loaders: { userLoader } }) => {
    if (!family.ownerId) return null;

    try {
      // myFamily populates ownerId, so it can be a user document and not an id
      const ownerId = family.ownerId._id || family.ownerId;
      return await userLoader.load(ownerId.toString());
    } catch (error) {
      console.error("Error loading family owner:", error);
      return null;
    }
  },

  currency: async (family, _, { loaders: { currencyLoader } }) => {
    if (!family.currency) return null;
    if (family.currency.code) return family.currency;
    return currencyLoader.load(String(family.currency._id || family.currency));
  },

  members: async (family) => {
    try {
      const members = await User.find({
        familyId: family._id.toString ? family._id.toString() : family._id,
        isActive: true,
      }).sort({ roleInFamily: 1, firstName: 1 });

      return members;
    } catch (error) {
      console.error("Error loading family members:", error);
      return [];
    }
  },
};

module.exports = Family;
