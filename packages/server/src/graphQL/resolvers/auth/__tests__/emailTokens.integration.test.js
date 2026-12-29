const mongoose = require("mongoose");
const { User, Family } = require("../../../../database/schemas");
const { enhanceContextWithAuth } = require("../../../../auth/authContext");
const {
  verifyInvitationToken,
  TOKEN_TYPES,
} = require("../../../../auth/jwtUtils");
const { sendVerificationEmailResolver } = require("../sendVerificationEmail");
const { verifyEmailResolver } = require("../verifyEmail");
const { inviteToFamilyResolver } = require("../inviteToFamily");

jest.mock("../../../../auth/redisClient", () => ({
  isTokenBlacklisted: jest.fn(async () => false),
  blacklistToken: jest.fn(async () => true),
}));
jest.mock("../../../../auth/emailService", () => ({
  sendVerificationEmail: jest.fn(async () => true),
  sendFamilyInvitationEmail: jest.fn(async () => true),
}));
const emailService = require("../../../../auth/emailService");

const bearer = (token) => ({
  headers: {
    get: (name) =>
      name.toLowerCase() === "authorization" ? `Bearer ${token}` : null,
  },
});

const asSession = async (token) =>
  (await enhanceContextWithAuth({ request: bearer(token) }, {})).auth;

describe("email link tokens", () => {
  let user;

  beforeEach(async () => {
    jest.clearAllMocks();
    await Promise.all([User.deleteMany({}), Family.deleteMany({})]);
    user = await User.create({
      firstName: "Ann",
      lastName: "Test",
      email: `ann.${new mongoose.Types.ObjectId()}@example.com`,
      password: "Str0ng!Passw0rd",
      isActive: true,
    });
  });

  it("the verification email token verifies the address and is not a session", async () => {
    await sendVerificationEmailResolver(null, { email: user.email });
    const token = emailService.sendVerificationEmail.mock.calls[0][1];

    expect((await asSession(token)).isAuthenticated).toBe(false);

    await expect(verifyEmailResolver(null, { token })).resolves.toBe(true);
    const reloaded = await User.findById(user._id);
    expect(reloaded.isEmailVerified).toBe(true);
  });

  it("the invitation email token verifies as an invitation and is not a session", async () => {
    const family = await Family.create({
      name: "Tests",
      ownerId: user._id,
      currency: new mongoose.Types.ObjectId(),
      isActive: true,
    });
    await User.updateOne(
      { _id: user._id },
      { familyId: family._id, roleInFamily: "OWNER" }
    );
    const owner = await User.findById(user._id).lean();

    await inviteToFamilyResolver(
      null,
      { input: { email: "new.person@example.com", role: "MEMBER" } },
      { auth: { user: owner } }
    );
    const token = emailService.sendFamilyInvitationEmail.mock.calls[0][1];

    const decoded = verifyInvitationToken(token);
    expect(decoded.type).toBe(TOKEN_TYPES.INVITATION);
    expect(decoded.inviteeEmail).toBe("new.person@example.com");
    expect((await asSession(token)).isAuthenticated).toBe(false);
  });

  it("the invitation email states the lifetime of the token it carries", () => {
    const {
      invitationTokenExpiry,
      describeLifetime,
    } = require("../../../../auth/authConfig");
    const jwt = require("jsonwebtoken");
    const { generateInvitationToken } = require("../../../../auth/jwtUtils");
    const { exp, iat } = jwt.decode(generateInvitationToken({ x: 1 }));
    const seconds = exp - iat;
    expect(describeLifetime(invitationTokenExpiry)).toBe(
      `${seconds / 3600} hours`
    );
  });
});
