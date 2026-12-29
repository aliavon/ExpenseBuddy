const { verifyAccessToken, extractTokenFromHeader } = require("./jwtUtils");
const { isTokenBlacklisted } = require("./redisClient");
const authConfig = require("./authConfig");
const { User, Family } = require("../database/schemas");

async function enhanceContextWithAuth(params, baseContext) {
  const { request } = params;

  const headers = request?.headers || {};

  let authHeader;
  if (typeof headers.get === "function") {
    authHeader = headers.get("authorization") || headers.get("Authorization");
  } else {
    authHeader = headers.authorization || headers.Authorization;
  }

  let authContext = {
    isAuthenticated: false,
    user: null,
    family: null,
    permissions: {
      canViewFamily: false,
      canEditFamily: false,
      canInviteMembers: false,
      canManageMembers: false,
      canDeleteFamily: false,
    },
  };

  if (!authHeader) {
    return { ...baseContext, auth: authContext };
  }

  try {
    const token = extractTokenFromHeader(authHeader);
    const payload = verifyAccessToken(token);

    try {
      const blacklisted = await isTokenBlacklisted(token);
      if (blacklisted) {
        authContext.error = "Token has been revoked";
        return { ...baseContext, auth: authContext };
      }
    } catch (redisError) {
      if (redisError.message === "Token has been revoked") {
        authContext.error = "Token has been revoked";
        return { ...baseContext, auth: authContext };
      }
      if (authConfig.revocationFailMode === "closed") {
        console.error(
          "Revocation list unavailable, rejecting the token:",
          redisError.message
        );
        authContext.error = "Token revocation check unavailable";
        return { ...baseContext, auth: authContext };
      }
      console.warn(
        "Redis blacklist check failed, continuing without blacklist check:",
        redisError.message
      );
    }

    if (!payload.userId) {
      throw new Error("Invalid token payload: missing userId");
    }

    const user = await User.findById(payload.userId).lean();
    if (!user) {
      throw new Error("User not found");
    }

    if (!user.isActive) {
      throw new Error("User account is deactivated");
    }

    if ((payload.tokenVersion || 0) !== (user.tokenVersion || 0)) {
      throw new Error("Session has been invalidated");
    }

    if (user.mustResetPassword) {
      throw new Error("Password reset required");
    }

    const family = user.familyId
      ? await Family.findById(user.familyId).lean()
      : null;
    authContext = buildAuthContext(user, family);
    authContext.token = token;
  } catch (error) {
    console.warn("Auth context error:", error.message);
    authContext = {
      isAuthenticated: false,
      user: null,
      family: null,
      permissions: {
        canViewFamily: false,
        canEditFamily: false,
        canInviteMembers: false,
        canManageMembers: false,
        canDeleteFamily: false,
      },
      error: error.message,
    };
  }

  return { ...baseContext, auth: authContext };
}

/**
 * The authenticated auth context for a loaded user and their family. The test context uses the
 * same function, so a test sees the shape a request gets.
 */
function buildAuthContext(user, family) {
  const authContext = {
    isAuthenticated: true,
    // a lean document has no `id` virtual; resolvers read auth.user.id and
    // new ObjectId(undefined) silently yields a random id
    user: { ...user, id: user._id.toString() },
    family: null,
    permissions: calculatePermissions(null),
  };
  if (family && family.isActive) {
    authContext.family = family;
    authContext.permissions = calculatePermissions(user.roleInFamily);
  }
  return authContext;
}

function calculatePermissions(role) {
  const permissions = {
    canViewFamily: false,
    canEditFamily: false,
    canInviteMembers: false,
    canManageMembers: false,
    canDeleteFamily: false,
  };

  if (!role) {
    return permissions;
  }

  switch (role.toUpperCase()) {
    case "OWNER":
      permissions.canViewFamily = true;
      permissions.canEditFamily = true;
      permissions.canInviteMembers = true;
      permissions.canManageMembers = true;
      permissions.canDeleteFamily = true;
      break;

    case "ADMIN":
      permissions.canViewFamily = true;
      permissions.canEditFamily = true;
      permissions.canInviteMembers = true;
      permissions.canManageMembers = true;
      permissions.canDeleteFamily = false;
      break;

    case "MEMBER":
      permissions.canViewFamily = true;
      permissions.canEditFamily = false;
      permissions.canInviteMembers = false;
      permissions.canManageMembers = false;
      permissions.canDeleteFamily = false;
      break;

    default:
      break;
  }

  return permissions;
}

function requireAuth(context) {
  if (!context.auth?.isAuthenticated) {
    throw new Error("Authentication required");
  }
  return context.auth;
}

function requireFamily(context) {
  const auth = requireAuth(context);

  if (!auth.family) {
    throw new Error("Family membership required");
  }

  return auth;
}

function requirePermission(context, permission) {
  const auth = requireFamily(context);

  if (!auth.permissions[permission]) {
    throw new Error(`Permission denied: ${permission} required`);
  }

  return auth;
}

function requireFamilyAccess(context, familyId) {
  const auth = requireFamily(context);

  if (auth.family._id.toString() !== familyId.toString()) {
    throw new Error("Access denied: Different family");
  }

  return auth;
}

function requireSelfOrAdmin(context, userId) {
  const auth = requireAuth(context);

  if (userId && auth.user._id.toString() === userId.toString()) {
    return auth;
  }

  if (!auth.permissions?.canManageMembers) {
    throw new Error(
      "Access denied: Can only access own data or need admin rights"
    );
  }

  return auth;
}

function requireEmailVerified(context) {
  const auth = requireAuth(context);

  if (!auth.user.isEmailVerified) {
    throw new Error("Email verification required");
  }

  return auth;
}

function getUserId(context) {
  const auth = requireAuth(context);
  return auth.user._id;
}

function getFamilyId(context) {
  const auth = requireFamily(context);
  return auth.family._id;
}

function isOwner(context) {
  const auth = requireFamily(context);
  return auth.user.roleInFamily?.toUpperCase() === "OWNER";
}

function isAdminOrOwner(context) {
  const auth = requireFamily(context);
  const role = auth.user.roleInFamily?.toUpperCase();
  return role === "OWNER" || role === "ADMIN";
}

function getOptionalAuth(context) {
  return context.auth || null;
}

module.exports = {
  enhanceContextWithAuth,
  buildAuthContext,

  calculatePermissions,

  requireAuth,
  requireFamily,
  requirePermission,
  requireFamilyAccess,
  requireSelfOrAdmin,
  requireEmailVerified,

  getUserId,
  getFamilyId,
  isOwner,
  isAdminOrOwner,
  getOptionalAuth,
};
