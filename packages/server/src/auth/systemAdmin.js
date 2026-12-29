const { GraphQLError } = require("graphql");
const { getSystemAdminEmails } = require("../config");
const ERROR_CODES = require("../constants/errorCodes");
const { requireAuth } = require("./authContext");

// Only an active user with a verified email can be an admin: registration is open and
// does not prove ownership of the address, so a listed email alone proves nothing.
function isSystemAdmin(user) {
  if (!user || !user.email || !user.isActive || !user.isEmailVerified) {
    return false;
  }
  return getSystemAdminEmails().includes(String(user.email).toLowerCase());
}

function requireSystemAdmin(context) {
  const auth = requireAuth(context);

  if (!isSystemAdmin(auth.user)) {
    throw new GraphQLError("System administrator rights required", {
      extensions: { code: ERROR_CODES.FORBIDDEN },
    });
  }

  return auth;
}

module.exports = { isSystemAdmin, requireSystemAdmin };
