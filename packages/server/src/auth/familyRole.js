const FAMILY_ROLES = Object.freeze({
  OWNER: "OWNER",
  ADMIN: "ADMIN",
  MEMBER: "MEMBER",
});

// roleInFamily is the one authority for family permissions; Family.ownerId
// only names the owner for display and for the "cannot join your own family" rule.
function hasFamilyRole(user, familyId, ...roles) {
  if (!user || !user.familyId || !familyId) return false;
  if (String(user.familyId._id || user.familyId) !== String(familyId)) {
    return false;
  }
  return roles.includes(String(user.roleInFamily || "").toUpperCase());
}

// Fields written whenever a user's membership changes, so familyId and role
// never drift apart.
const joinedAs = (familyId, role) => ({
  familyId,
  roleInFamily: role,
});
const leftFamily = () => ({
  familyId: null,
  roleInFamily: FAMILY_ROLES.MEMBER,
});

module.exports = { FAMILY_ROLES, hasFamilyRole, joinedAs, leftFamily };
