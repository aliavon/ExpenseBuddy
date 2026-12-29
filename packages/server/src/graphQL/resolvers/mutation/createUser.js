const { requirePermission } = require("../../../auth");

module.exports = async (_, { user }, context) => {
  const {
    schemas: { User },
    logger,
  } = context;

  const auth = requirePermission(context, "canManageMembers");

  const enrichedUser = {
    ...user,
    familyId: auth.user.familyId,
    email: user.email || "",
    password: user.password || "",
    isEmailVerified: false,
    isActive: true,
    roleInFamily: "MEMBER",
  };

  const newUser = await User.create(enrichedUser);

  logger.info(
    {
      id: newUser._id.toString(),
      familyId: auth.user.familyId,
      createdBy: auth.user.id,
    },
    "Successfully created family user"
  );

  return newUser;
};
