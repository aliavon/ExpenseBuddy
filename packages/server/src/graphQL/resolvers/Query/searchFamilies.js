const { GraphQLError } = require("graphql");
const { Family, User } = require("../../../database/schemas");
const ERROR_CODES = require("../../../constants/errorCodes");
const { toLiteralPattern } = require("../../../utils/searchTerm");

async function searchFamilies(parent, args, context) {
  const { auth } = context;

  if (!auth || !auth.isAuthenticated || !auth.user) {
    throw new GraphQLError("Authentication required", {
      extensions: { code: ERROR_CODES.UNAUTHENTICATED },
    });
  }
  const pattern = toLiteralPattern(args.searchTerm);

  try {
    const families = await Family.find({
      name: { $regex: pattern, $options: "i" },
      isActive: true,
    })
      .populate("ownerId", "firstName lastName")
      .limit(10);

    const searchResults = await Promise.all(
      families.map(async (family) => {
        const memberCount = await User.countDocuments({
          familyId: family._id,
          isActive: true,
        });

        return {
          id: family._id.toString(),
          name: family.name,
          description: family.description,
          memberCount,
          owner: family.ownerId,
        };
      })
    );

    return searchResults;
  } catch (error) {
    console.error("Error searching families:", error);
    throw new GraphQLError("Failed to search families", {
      extensions: { code: ERROR_CODES.INTERNAL_SERVER_ERROR },
    });
  }
}

module.exports = searchFamilies;
