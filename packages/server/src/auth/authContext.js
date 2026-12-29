const { verifyAccessToken, extractTokenFromHeader } = require("./jwtUtils");
const { isTokenBlacklisted } = require("./redisClient");
const authConfig = require("./authConfig");
const { User, Family } = require("../database/schemas");

/**
 * Auth context enhancer for GraphQL Yoga
 * Replaces Express middleware approach
 */
async function enhanceContextWithAuth(params, baseContext) {
  const { request } = params;

  // Extract token from request headers - safely handle missing headers
  const headers = request?.headers || {};

  // Headers might be a Headers object, need to use .get() method
  let authHeader;
  if (typeof headers.get === "function") {
    // Headers object (GraphQL Yoga 4.x)
    authHeader = headers.get("authorization") || headers.get("Authorization");
  } else {
    // Plain object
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

  // If no auth header, return unauthenticated context
  if (!authHeader) {
    return { ...baseContext, auth: authContext };
  }

  try {
    // Extract and verify token: the signature is checked before Redis is asked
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

    // Load user from database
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
    // Return unauthenticated context on any auth error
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

/**
 * Calculate permissions based on user role in family
 */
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
      // Unknown role, no permissions
      break;
  }

  return permissions;
}

/**
 * Require authentication middleware
 * Throws error if user is not authenticated
 */
function requireAuth(context) {
  if (!context.auth?.isAuthenticated) {
    throw new Error("Authentication required");
  }
  return context.auth;
}

/**
 * Require family membership
 * Throws error if user is not part of a family
 */
function requireFamily(context) {
  const auth = requireAuth(context);

  if (!auth.family) {
    throw new Error("Family membership required");
  }

  return auth;
}

/**
 * Require specific permission
 */
function requirePermission(context, permission) {
  const auth = requireFamily(context);

  if (!auth.permissions[permission]) {
    throw new Error(`Permission denied: ${permission} required`);
  }

  return auth;
}

/**
 * Check if user can access specific family data
 */
function requireFamilyAccess(context, familyId) {
  const auth = requireFamily(context);

  if (auth.family._id.toString() !== familyId.toString()) {
    throw new Error("Access denied: Different family");
  }

  return auth;
}

/**
 * Check if user can access their own data or has admin rights
 */
function requireSelfOrAdmin(context, userId) {
  const auth = requireAuth(context);

  // User can access their own data
  if (userId && auth.user._id.toString() === userId.toString()) {
    return auth;
  }

  // Or must have member management permission
  if (!auth.permissions?.canManageMembers) {
    throw new Error(
      "Access denied: Can only access own data or need admin rights"
    );
  }

  return auth;
}

/**
 * Middleware to check email verification
 */
function requireEmailVerified(context) {
  const auth = requireAuth(context);

  if (!auth.user.isEmailVerified) {
    throw new Error("Email verification required");
  }

  return auth;
}

/**
 * Extract user ID from context
 */
function getUserId(context) {
  const auth = requireAuth(context);
  return auth.user._id;
}

/**
 * Extract family ID from context
 */
function getFamilyId(context) {
  const auth = requireFamily(context);
  return auth.family._id;
}

/**
 * Check if user is family owner
 */
function isOwner(context) {
  const auth = requireFamily(context);
  return auth.user.roleInFamily?.toUpperCase() === "OWNER";
}

/**
 * Check if user is admin or owner
 */
function isAdminOrOwner(context) {
  const auth = requireFamily(context);
  const role = auth.user.roleInFamily?.toUpperCase();
  return role === "OWNER" || role === "ADMIN";
}

/**
 * Optional auth - returns auth info but doesn't throw if not authenticated
 */
function getOptionalAuth(context) {
  return context.auth || null;
}

module.exports = {
  // Main context enhancer
  enhanceContextWithAuth,
  buildAuthContext,

  // Permission calculation
  calculatePermissions,

  // Auth checks
  requireAuth,
  requireFamily,
  requirePermission,
  requireFamilyAccess,
  requireSelfOrAdmin,
  requireEmailVerified,

  // Utility functions
  getUserId,
  getFamilyId,
  isOwner,
  isAdminOrOwner,
  getOptionalAuth,
};
