const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { User, Family, Currency } = require("../../../../database/schemas");
const register = require("../register");
const { registerResolver } = register;

jest.mock("../../../../auth/emailService", () => ({
  sendVerificationEmail: jest.fn(async () => true),
}));
const { sendVerificationEmail } = require("../../../../auth/emailService");

const PASSWORD = "Str0ng!Passw0rd";
const input = (overrides = {}) => ({
  input: {
    firstName: "John",
    lastName: "Doe",
    email: "John@Example.com",
    password: PASSWORD,
    ...overrides,
  },
});

describe("register resolver", () => {
  let usd;

  beforeEach(async () => {
    jest.clearAllMocks();
    await Promise.all([
      User.deleteMany({}),
      Family.deleteMany({}),
      Currency.deleteMany({}),
    ]);
    usd = await Currency.create({ name: "Dollar", code: "USD", symbol: "$" });
  });

  const stored = () =>
    User.findOne({}).select(
      "+password +emailVerificationToken +emailVerificationExpires"
    );

  it("registers a user with a lowercase email, one bcrypt hash and a verification token", async () => {
    const result = await registerResolver(null, input());

    expect(result.success).toBe(true);
    const user = await stored();
    expect(user.email).toBe("john@example.com");
    expect(await bcrypt.compare(PASSWORD, user.password)).toBe(true);
    expect(user.isEmailVerified).toBe(false);
    expect(user.emailVerificationToken).toBeTruthy();
    expect(user.emailVerificationExpires.getTime()).toBeGreaterThan(Date.now());
    expect(sendVerificationEmail).toHaveBeenCalledWith(
      "john@example.com",
      user.emailVerificationToken,
      "John"
    );
  });

  it("creates the family as OWNER with the family pointing back at the user", async () => {
    await registerResolver(null, input({ familyName: "Doe Family" }));

    const user = await stored();
    const family = await Family.findOne({});
    expect(family).toMatchObject({
      name: "Doe Family",
      currency: usd._id,
      timezone: "UTC",
      isActive: true,
    });
    expect(String(family.ownerId)).toBe(String(user._id));
    expect(user).toMatchObject({ familyId: family._id, roleInFamily: "OWNER" });
  });

  it("joins an existing family as MEMBER with a valid invite code", async () => {
    const family = await Family.create({
      name: "Existing",
      ownerId: new mongoose.Types.ObjectId(),
      currency: usd._id,
      inviteCode: "ABCDEF0123456789",
      inviteCodeExpires: new Date(Date.now() + 60000),
    });

    await registerResolver(null, input({ inviteCode: "ABCDEF0123456789" }));

    expect(await stored()).toMatchObject({
      familyId: family._id,
      roleInFamily: "MEMBER",
    });
    expect(await Family.countDocuments()).toBe(1);
  });

  it.each([
    ["unknown", {}],
    ["expired", { inviteCodeExpires: new Date(Date.now() - 1000) }],
  ])("rejects an %s invite code and creates no user", async (_n, extra) => {
    await Family.create({
      name: "Existing",
      ownerId: new mongoose.Types.ObjectId(),
      currency: usd._id,
      inviteCode: "ABCDEF0123456789",
      inviteCodeExpires: new Date(Date.now() + 60000),
      ...extra,
    });
    const code = extra.inviteCodeExpires
      ? "ABCDEF0123456789"
      : "0000000000000000";

    await expect(
      registerResolver(null, input({ inviteCode: code }))
    ).rejects.toMatchObject({ extensions: { code: "INVALID_INVITE_CODE" } });
    expect(await User.countDocuments()).toBe(0);
  });

  it("registers without a family", async () => {
    await registerResolver(null, input());

    expect(await stored()).toMatchObject({
      familyId: null,
      roleInFamily: "MEMBER",
    });
    expect(await Family.countDocuments()).toBe(0);
  });

  it("fails clearly and creates nothing when the default currency is missing", async () => {
    await Currency.deleteMany({});

    await expect(
      registerResolver(null, input({ familyName: "Doe Family" }))
    ).rejects.toMatchObject({
      extensions: { code: "DEFAULT_CURRENCY_NOT_FOUND" },
    });
    expect(await User.countDocuments()).toBe(0);
    expect(await Family.countDocuments()).toBe(0);
  });

  it("still registers when the verification email cannot be sent", async () => {
    sendVerificationEmail.mockRejectedValueOnce(new Error("smtp down"));
    jest.spyOn(console, "warn").mockImplementation(() => {});

    await expect(registerResolver(null, input())).resolves.toMatchObject({
      success: true,
    });
    expect(await User.countDocuments()).toBe(1);
  });

  it("the exported resolver validates its input", async () => {
    await expect(
      register(null, { input: { email: "not-an-email" } })
    ).rejects.toMatchObject({ extensions: { code: "VALIDATION_ERROR" } });
  });
});
