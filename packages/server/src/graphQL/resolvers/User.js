const UserResolver = {
  id: (user) => {
    return user.id || user._id;
  },

  fullName: (user) => {
    const parts = [user.firstName, user.middleName, user.lastName].filter(
      Boolean
    );
    return parts.join(" ");
  },

  language: (user) => user.language || "en",

  /**
   * Transform populated familyId to ID string for GraphQL
   * GraphQL schema expects: familyId: ID
   * But Mongoose populate returns full Family object
   */
  familyId: (user) => {
    if (
      user.familyId &&
      typeof user.familyId === "object" &&
      user.familyId._id
    ) {
      return user.familyId._id;
    }
    return user.familyId;
  },

  telegram: (user) => {
    const isLinked = Boolean(user.telegramChatId);
    return {
      isLinked,
      username: isLinked ? user.telegramUsername || null : null,
      linkedAt:
        isLinked && user.telegramLinkedAt ? user.telegramLinkedAt : null,
    };
  },
};

module.exports = UserResolver;
