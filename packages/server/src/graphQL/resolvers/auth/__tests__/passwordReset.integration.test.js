const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { User } = require("../../../../database/schemas");
const { enhanceContextWithAuth } = require("../../../../auth/authContext");
const { requestPasswordResetResolver } = require("../requestPasswordReset");
const { resetPasswordResolver } = require("../resetPassword");
const { loginResolver } = require("../login");
const { refreshTokenResolver } = require("../refreshToken");

jest.mock("../../../../auth/redisClient", () => {
  const blacklist = new Set();
  return {
    blacklistToken: jest.fn(async (t) => blacklist.add(t) && true),
    isTokenBlacklisted: jest.fn(async (t) => blacklist.has(t)),
  };
});
jest.mock("../../../../auth/emailService", () => ({
  sendPasswordResetEmail: jest.fn(async () => true),
}));
const emailService = require("../../../../auth/emailService");

const OLD_PASSWORD = "Str0ng!Passw0rd";
const NEW_PASSWORD = "An0ther!Passw0rd";

const asSession = async (token) =>
  (
    await enhanceContextWithAuth(
      {
        request: {
          headers: {
            get: (n) =>
              n.toLowerCase() === "authorization" ? `Bearer ${token}` : null,
          },
        },
      },
      {}
    )
  ).auth;

describe("password reset links and sessions", () => {
  let user;
  const lastLink = () => {
    const calls = emailService.sendPasswordResetEmail.mock.calls;
    return calls[calls.length - 1][1];
  };
  const request = () =>
    requestPasswordResetResolver(null, { email: user.email });
  const reset = (token) =>
    resetPasswordResolver(null, {
      input: { token, newPassword: NEW_PASSWORD },
    });
  const login = (password) =>
    loginResolver(null, { input: { email: user.email, password } });

  beforeEach(async () => {
    jest.clearAllMocks();
    await User.deleteMany({});
    user = await User.create({
      firstName: "Ann",
      lastName: "Test",
      email: `ann.${new mongoose.Types.ObjectId()}@example.com`,
      password: OLD_PASSWORD,
      isActive: true,
    });
  });

  it("a reset link works once", async () => {
    await request();
    const link = lastLink();

    await expect(reset(link)).resolves.toBe(true);
    await expect(reset(link)).rejects.toThrow(/Invalid or expired reset token/);

    const stored = await User.findById(user._id).select(
      "+passwordResetToken +passwordResetExpires +password"
    );
    expect(stored.passwordResetToken).toBeUndefined();
    expect(await bcrypt.compare(NEW_PASSWORD, stored.password)).toBe(true);
  });

  it("requesting a new link invalidates the previous one, even in the same second", async () => {
    await request();
    const first = lastLink();
    await request();
    const second = lastLink();

    expect(second).not.toBe(first);
    await expect(reset(first)).rejects.toThrow(
      /Invalid or expired reset token/
    );
    await expect(reset(second)).resolves.toBe(true);
  });

  it("a reset verifies an unverified address, so the new password signs in", async () => {
    await expect(login(OLD_PASSWORD)).rejects.toMatchObject({
      extensions: { code: "EMAIL_NOT_VERIFIED" },
    });

    await request();
    await reset(lastLink());

    expect((await User.findById(user._id)).isEmailVerified).toBe(true);
    expect((await login(NEW_PASSWORD)).accessToken).toBeTruthy();
  });

  it("sessions issued before the reset stop working and the new password logs in", async () => {
    await User.updateOne({ _id: user._id }, { isEmailVerified: true });
    const before = await login(OLD_PASSWORD);
    expect((await asSession(before.accessToken)).isAuthenticated).toBe(true);

    await request();
    await reset(lastLink());

    expect((await asSession(before.accessToken)).isAuthenticated).toBe(false);
    await expect(
      refreshTokenResolver(null, { token: before.refreshToken })
    ).rejects.toThrow(/Invalid or expired refresh token/);

    const after = await login(NEW_PASSWORD);
    expect((await asSession(after.accessToken)).isAuthenticated).toBe(true);
    const refreshed = await refreshTokenResolver(null, {
      token: after.refreshToken,
    });
    expect((await asSession(refreshed.accessToken)).isAuthenticated).toBe(true);
  });
});
