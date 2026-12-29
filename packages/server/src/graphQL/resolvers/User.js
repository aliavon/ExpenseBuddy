/**
 * User field resolvers
 * Handle transformation of populated fields to match GraphQL schema
 */

const UserResolver = {
  id: (user) => {
    return user.id || user._id;
  },

  /**
   * Compute fullName from firstName, middleName, lastName
   */
  fullName: (user) => {
    const parts = [user.firstName, user.middleName, user.lastName].filter(
      Boolean
    );
    return parts.join(" ");
  },

  /**
   * Users stored before the field existed (and lean reads) have no language
   */
  language: (user) => user.language || "en",

  /**
   * Transform populated familyId to ID string for GraphQL
   * GraphQL schema expects: familyId: ID
   * But Mongoose populate returns full Family object
   */
  familyId: (user) => {
    // If familyId is populated, return the ID
    if (
      user.familyId &&
      typeof user.familyId === "object" &&
      user.familyId._id
    ) {
      return user.familyId._id;
    }
    // If it's already an ID, return as is
    return user.familyId;
  },

  /**
   * Public Telegram status. chatId stays internal.
   */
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
