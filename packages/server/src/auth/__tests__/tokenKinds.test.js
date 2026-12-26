const jwt = require("jsonwebtoken");
const {
  TOKEN_TYPES,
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
} = require("../jwtUtils");
const { accessTokenSecret } = require("../authConfig");

const payload = { userId: "507f1f77bcf86cd799439011", email: "a@example.com" };

const generators = {
  access: generateAccessToken,
  refresh: generateRefreshToken,
  invitation: generateInvitationToken,
  verification: generateVerificationToken,
  passwordReset: generatePasswordResetToken,
};
const verifiers = {
  access: verifyAccessToken,
  refresh: verifyRefreshToken,
  invitation: verifyInvitationToken,
  verification: verifyVerificationToken,
  passwordReset: verifyPasswordResetToken,
};
const kinds = Object.keys(generators);

describe("token kinds", () => {
  describe.each(kinds)("a %s token", (issuedAs) => {
    const token = generators[issuedAs](payload);

    it.each(kinds)("verified as %s", (verifiedAs) => {
      if (issuedAs === verifiedAs) {
        expect(verifiers[verifiedAs](token).userId).toBe(payload.userId);
      } else {
        expect(() => verifiers[verifiedAs](token)).toThrow();
      }
    });
  });

  it("stamps the expected type claim on every kind", () => {
    const expected = {
      access: TOKEN_TYPES.ACCESS,
      refresh: TOKEN_TYPES.REFRESH,
      invitation: TOKEN_TYPES.INVITATION,
      verification: TOKEN_TYPES.VERIFICATION,
      passwordReset: TOKEN_TYPES.PASSWORD_RESET,
    };
    for (const kind of kinds) {
      expect(jwt.decode(generators[kind](payload)).type).toBe(expected[kind]);
    }
  });

  it("does not let a caller-supplied type override the kind", () => {
    const token = generateAccessToken({
      ...payload,
      type: "email_verification",
    });
    expect(jwt.decode(token).type).toBe(TOKEN_TYPES.ACCESS);
  });

  it("rejects a correctly signed token whose type claim is wrong", () => {
    const forged = jwt.sign(
      { ...payload, type: TOKEN_TYPES.VERIFICATION },
      accessTokenSecret,
      {
        issuer: "expense-buddy",
        audience: "expense-buddy-invitation",
        expiresIn: "1h",
      }
    );
    expect(() => verifyInvitationToken(forged)).toThrow(/wrong token type/);
  });

  it("rejects a token without a type claim", () => {
    const untyped = jwt.sign(payload, accessTokenSecret, {
      issuer: "expense-buddy",
      audience: "expense-buddy-app",
      expiresIn: "1h",
    });
    expect(() => verifyAccessToken(untyped)).toThrow(/wrong token type/);
  });
});
