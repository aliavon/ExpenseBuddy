const FamilyJoinRequestResolver = {
  id: (familyJoinRequest) => {
    return familyJoinRequest._id || familyJoinRequest.id;
  },

  /**
   * Transform populated userId to User object
   * GraphQL schema expects: user: User!
   * Mongoose populate returns full User object
   */
  user: (familyJoinRequest) => {
    if (
      familyJoinRequest.userId &&
      typeof familyJoinRequest.userId === "object" &&
      familyJoinRequest.userId._id
    ) {
      return familyJoinRequest.userId;
    }
    return null;
  },

  /**
   * Transform populated familyId to Family object
   * GraphQL schema expects: family: Family!
   * Mongoose populate returns full Family object
   */
  family: (familyJoinRequest) => {
    if (
      familyJoinRequest.familyId &&
      typeof familyJoinRequest.familyId === "object" &&
      familyJoinRequest.familyId._id
    ) {
      return familyJoinRequest.familyId;
    }
    return null;
  },

  /**
   * Transform populated ownerId to User object
   * GraphQL schema expects: owner: User!
   * Mongoose populate returns full User object
   */
  owner: (familyJoinRequest) => {
    if (
      familyJoinRequest.ownerId &&
      typeof familyJoinRequest.ownerId === "object" &&
      familyJoinRequest.ownerId._id
    ) {
      return familyJoinRequest.ownerId;
    }
    return null;
  },

  requestedAt: (familyJoinRequest) => {
    if (familyJoinRequest.requestedAt instanceof Date) {
      return familyJoinRequest.requestedAt.toISOString();
    }
    return familyJoinRequest.requestedAt;
  },

  respondedAt: (familyJoinRequest) => {
    if (familyJoinRequest.respondedAt instanceof Date) {
      return familyJoinRequest.respondedAt.toISOString();
    }
    return familyJoinRequest.respondedAt;
  },
};

module.exports = FamilyJoinRequestResolver;
