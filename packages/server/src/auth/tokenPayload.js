// A populated familyId is a Family document; only its id string belongs in a token.
function buildTokenPayload(user) {
  const family = user.familyId;
  const familyId = family ? String(family._id || family) : null;
  return {
    userId: String(user._id),
    email: user.email,
    familyId,
    roleInFamily: user.roleInFamily,
    tokenVersion: user.tokenVersion || 0,
  };
}

module.exports = { buildTokenPayload };
