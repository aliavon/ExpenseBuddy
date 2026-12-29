const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { User, Family, Currency } = require("../../../../database/schemas");
const { enhanceContextWithAuth } = require("../../../../auth/authContext");
const {
  generateAccessToken,
  generateInvitationToken,
} = require("../../../../auth/jwtUtils");
const { loadAuthConfig } = require("../../../../auth/authConfig");
const acceptFamilyInvitation = require("../acceptFamilyInvitation");
const ERROR_CODES = require("../../../../constants/errorCodes");

jest.mock("../../../../auth/redisClient", () => ({
  isTokenBlacklisted: jest.fn(async () => false),
  blacklistToken: jest.fn(async () => true),
}));

const mkUser = (email, extra = {}) =>
  User.create({
    firstName: "Test",
    lastName: "User",
    email,
    password: "Str0ng!Passw0rd",
    isActive: true,
    ...extra,
  });

const ctxOf = async (user) => {
  const token = generateAccessToken({ userId: String(user._id) });
  const request = {
    headers: {
      get: (n) =>
        n.toLowerCase() === "authorization" ? `Bearer ${token}` : null,
    },
  };
  return enhanceContextWithAuth({ request }, {});
};

const accept = async (user, token) =>
  acceptFamilyInvitation(null, { token }, await ctxOf(user));

const codeOf = async (promise) => {
  try {
    await promise;
  } catch (error) {
    return error.extensions?.code;
  }
  return null;
};

describe("acceptFamilyInvitation", () => {
  let family;
  let owner;
  const inviteeEmail = "invitee@example.com";

  const invitationFor = (overrides = {}) =>
    generateInvitationToken({
      inviteeEmail,
      familyId: family._id,
      familyName: family.name,
      role: "MEMBER",
      invitedBy: owner._id,
      ...overrides,
    });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Family.deleteMany({}),
      Currency.deleteMany({}),
    ]);
    const currency = await Currency.create({
      name: "Zloty",
      code: "PLN",
      symbol: "zł",
      isActive: true,
    });
    owner = await mkUser("owner@example.com");
    family = await Family.create({
      name: "Invites",
      ownerId: owner._id,
      currency: currency._id,
    });
    await User.updateOne(
      { _id: owner._id },
      { familyId: family._id, roleInFamily: "OWNER" }
    );
  });

  it("adds the invited user with the invited role and writes familyId and role together", async () => {
    const invitee = await mkUser(inviteeEmail);

    const joined = await accept(invitee, invitationFor({ role: "ADMIN" }));

    expect(String(joined._id)).toBe(String(family._id));
    const stored = await User.findById(invitee._id);
    expect(String(stored.familyId)).toBe(String(family._id));
    expect(stored.roleInFamily).toBe("ADMIN");
  });

  it("matches the address regardless of case", async () => {
    const invitee = await mkUser(inviteeEmail);

    await accept(
      invitee,
      invitationFor({ inviteeEmail: "Invitee@Example.COM" })
    );

    expect(String((await User.findById(invitee._id)).familyId)).toBe(
      String(family._id)
    );
  });

  it("refuses an account other than the invited one and changes nothing", async () => {
    const stranger = await mkUser("stranger@example.com");

    expect(await codeOf(accept(stranger, invitationFor()))).toBe(
      ERROR_CODES.FORBIDDEN
    );
    expect((await User.findById(stranger._id)).familyId).toBeNull();
  });

  it("refuses a user who already has a family", async () => {
    const invitee = await mkUser(inviteeEmail, {
      familyId: new mongoose.Types.ObjectId(),
      roleInFamily: "MEMBER",
    });

    expect(await codeOf(accept(invitee, invitationFor()))).toBe(
      ERROR_CODES.ALREADY_IN_FAMILY
    );
  });

  it("a second use of the same token neither adds the user again nor changes the role", async () => {
    const invitee = await mkUser(inviteeEmail);
    const token = invitationFor({ role: "ADMIN" });
    await accept(invitee, token);
    await User.updateOne({ _id: invitee._id }, { roleInFamily: "MEMBER" });

    expect(await codeOf(accept(await User.findById(invitee._id), token))).toBe(
      ERROR_CODES.ALREADY_IN_FAMILY
    );
    expect((await User.findById(invitee._id)).roleInFamily).toBe("MEMBER");
  });

  it("refuses an inactive family", async () => {
    const invitee = await mkUser(inviteeEmail);
    await Family.updateOne({ _id: family._id }, { isActive: false });

    expect(await codeOf(accept(invitee, invitationFor()))).toBe(
      ERROR_CODES.FAMILY_NOT_FOUND
    );
    expect((await User.findById(invitee._id)).familyId).toBeNull();
  });

  it("refuses an OWNER invitation, a token of another type and garbage", async () => {
    const invitee = await mkUser(inviteeEmail);
    const access = generateAccessToken({ userId: String(invitee._id) });

    for (const token of [
      invitationFor({ role: "OWNER" }),
      access,
      "not-a-jwt",
    ]) {
      expect(await codeOf(accept(invitee, token))).toBe(
        ERROR_CODES.INVALID_TOKEN
      );
    }
    expect((await User.findById(invitee._id)).familyId).toBeNull();
  });

  it("reports an expired invitation as expired", async () => {
    const invitee = await mkUser(inviteeEmail);
    const { accessTokenSecret } = loadAuthConfig();
    const expired = jwt.sign(
      {
        inviteeEmail,
        familyId: String(family._id),
        role: "MEMBER",
        type: "invitation",
      },
      accessTokenSecret,
      {
        expiresIn: -10,
        issuer: "expense-buddy",
        audience: "expense-buddy-invitation",
      }
    );

    expect(await codeOf(accept(invitee, expired))).toBe(
      ERROR_CODES.TOKEN_EXPIRED
    );
  });

  it("requires a signed-in user", async () => {
    const code = await codeOf(
      acceptFamilyInvitation(null, { token: invitationFor() }, { auth: null })
    );

    expect(code).toBe(ERROR_CODES.UNAUTHENTICATED);
  });
});
