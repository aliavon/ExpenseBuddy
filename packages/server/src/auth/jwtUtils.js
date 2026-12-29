const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const {
  accessTokenSecret: ACCESS_TOKEN_SECRET,
  refreshTokenSecret: REFRESH_TOKEN_SECRET,
  accessTokenExpiry: ACCESS_TOKEN_EXPIRY,
  refreshTokenExpiry: REFRESH_TOKEN_EXPIRY,
  invitationTokenExpiry: INVITATION_TOKEN_EXPIRY,
  verificationTokenExpiry: VERIFICATION_TOKEN_EXPIRY,
} = require("./authConfig");

// Every token carries its kind in the `type` claim and every verifier checks it,
// on top of the per-kind audience and secret.
const TOKEN_TYPES = Object.freeze({
  ACCESS: "access",
  REFRESH: "refresh",
  INVITATION: "family_invitation",
  VERIFICATION: "email_verification",
  PASSWORD_RESET: "password_reset",
});

function assertTokenType(payload, expected) {
  if (!payload || payload.type !== expected) {
    throw new Error(`wrong token type, expected ${expected}`);
  }
  return payload;
}

function generateAccessToken(payload) {
  return jwt.sign(
    { ...payload, type: TOKEN_TYPES.ACCESS },
    ACCESS_TOKEN_SECRET,
    {
      expiresIn: ACCESS_TOKEN_EXPIRY,
      issuer: "expense-buddy",
      audience: "expense-buddy-app",
    }
  );
}

function generateRefreshToken(payload) {
  return jwt.sign(
    { ...payload, type: TOKEN_TYPES.REFRESH },
    REFRESH_TOKEN_SECRET,
    {
      expiresIn: REFRESH_TOKEN_EXPIRY,
      // Rotation revokes the presented token; without an id, a token issued in the same second
      // as the one it replaces is the same string and is revoked with it
      jwtid: crypto.randomUUID(),
      issuer: "expense-buddy",
      audience: "expense-buddy-app",
    }
  );
}

function generateInvitationToken(payload) {
  return jwt.sign(
    { ...payload, type: TOKEN_TYPES.INVITATION },
    ACCESS_TOKEN_SECRET,
    {
      expiresIn: INVITATION_TOKEN_EXPIRY,
      issuer: "expense-buddy",
      audience: "expense-buddy-invitation",
    }
  );
}

function generateVerificationToken(payload) {
  return jwt.sign(
    { ...payload, type: TOKEN_TYPES.VERIFICATION },
    ACCESS_TOKEN_SECRET,
    {
      expiresIn: VERIFICATION_TOKEN_EXPIRY,
      issuer: "expense-buddy",
      audience: "expense-buddy-verification",
    }
  );
}

function generatePasswordResetToken(payload) {
  return jwt.sign(
    { ...payload, type: TOKEN_TYPES.PASSWORD_RESET },
    ACCESS_TOKEN_SECRET,
    {
      jwtid: crypto.randomUUID(), // two requests in one second must not mint the same token
      expiresIn: "1h",
      issuer: "expense-buddy",
      audience: "expense-buddy-password-reset",
    }
  );
}

function verifyAccessToken(token) {
  try {
    return assertTokenType(
      jwt.verify(token, ACCESS_TOKEN_SECRET, {
        issuer: "expense-buddy",
        audience: "expense-buddy-app",
      }),
      TOKEN_TYPES.ACCESS
    );
  } catch (error) {
    throw new Error(`Invalid access token: ${error.message}`);
  }
}

function verifyRefreshToken(token) {
  try {
    return assertTokenType(
      jwt.verify(token, REFRESH_TOKEN_SECRET, {
        issuer: "expense-buddy",
        audience: "expense-buddy-app",
      }),
      TOKEN_TYPES.REFRESH
    );
  } catch (error) {
    throw new Error(`Invalid refresh token: ${error.message}`);
  }
}

function verifyInvitationToken(token) {
  try {
    return assertTokenType(
      jwt.verify(token, ACCESS_TOKEN_SECRET, {
        issuer: "expense-buddy",
        audience: "expense-buddy-invitation",
      }),
      TOKEN_TYPES.INVITATION
    );
  } catch (error) {
    throw new Error(`Invalid invitation token: ${error.message}`);
  }
}

function verifyVerificationToken(token) {
  try {
    return assertTokenType(
      jwt.verify(token, ACCESS_TOKEN_SECRET, {
        issuer: "expense-buddy",
        audience: "expense-buddy-verification",
      }),
      TOKEN_TYPES.VERIFICATION
    );
  } catch (error) {
    throw new Error(`Invalid verification token: ${error.message}`);
  }
}

function verifyPasswordResetToken(token) {
  try {
    return assertTokenType(
      jwt.verify(token, ACCESS_TOKEN_SECRET, {
        issuer: "expense-buddy",
        audience: "expense-buddy-password-reset",
      }),
      TOKEN_TYPES.PASSWORD_RESET
    );
  } catch (error) {
    throw new Error(`Invalid password reset token: ${error.message}`);
  }
}

function decodeToken(token) {
  try {
    return jwt.decode(token, { complete: true });
  } catch (error) {
    throw new Error(`Cannot decode token: ${error.message}`);
  }
}

function extractTokenFromHeader(authHeader) {
  if (!authHeader) {
    return null;
  }

  if (!authHeader.startsWith("Bearer ")) {
    throw new Error(
      "Invalid authorization header format. Expected: Bearer <token>"
    );
  }

  return authHeader.substring(7);
}

function getTokenPayload(token) {
  const decoded = decodeToken(token);
  return decoded?.payload || null;
}

function isTokenExpired(token) {
  try {
    const decoded = decodeToken(token);
    if (!decoded || !decoded.payload || !decoded.payload.exp) {
      return true;
    }
    const currentTime = Math.floor(Date.now() / 1000);
    return decoded.payload.exp < currentTime;
  } catch (error) {
    return true;
  }
}

function getTokenExpiry(token) {
  try {
    const decoded = decodeToken(token);
    return decoded?.payload?.exp || null;
  } catch (error) {
    return null;
  }
}

function getTokenTTL(token) {
  try {
    const expiry = getTokenExpiry(token);
    if (!expiry) return 0;

    const currentTime = Math.floor(Date.now() / 1000);
    const ttl = expiry - currentTime;

    return ttl > 0 ? ttl : 0;
  } catch (error) {
    return 0;
  }
}

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  generateInvitationToken,
  generateVerificationToken,
  generatePasswordResetToken,

  verifyAccessToken,
  verifyRefreshToken,
  verifyInvitationToken,
  verifyVerificationToken,
  verifyPasswordResetToken,

  decodeToken,
  extractTokenFromHeader,
  getTokenPayload,
  isTokenExpired,
  getTokenExpiry,
  getTokenTTL,

  TOKEN_TYPES,

  ACCESS_TOKEN_EXPIRY,
  REFRESH_TOKEN_EXPIRY,
};
