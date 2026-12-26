const mongoose = require("mongoose");
const { User, Family, Currency } = require("../../../../database/schemas");
const { enhanceContextWithAuth } = require("../../../../auth/authContext");
const { generateAccessToken } = require("../../../../auth/jwtUtils");
const { createFamilyResolver } = require("../createFamily");
const { joinFamilyByCodeResolver } = require("../joinFamilyByCode");
const joinFamilyByCode = require("../joinFamilyByCode");

jest.mock("../../../../auth/redisClient", () => ({
  isTokenBlacklisted: jest.fn(async () => false),
  blacklistToken: jest.fn(async () => true),
}));

const mkUser = (name) =>
  User.create({
    firstName: name,
    lastName: "Test",
    email: `${name}.${new mongoose.Types.ObjectId()}@example.com`,
    password: "Str0ng!Passw0rd",
    isActive: true,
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

describe("invite codes", () => {
  let owner;
  let joiner;
  let family;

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
    owner = await mkUser("owner");
    joiner = await mkUser("joiner");
    family = await createFamilyResolver(
      null,
      { input: { name: "Codes", currencyId: String(currency._id) } },
      await ctxOf(owner)
    );
  });

  it("createFamily issues a 16-character code that expires in the future", async () => {
    const stored = await Family.findById(family._id);

    expect(stored.inviteCode).toMatch(/^[A-F0-9]{16}$/);
    expect(stored.inviteCodeExpires.getTime()).toBeGreaterThan(Date.now());
  });

  it("a fresh code passes the request validation and joins the family", async () => {
    const { inviteCode } = await Family.findById(family._id);

    const joined = await joinFamilyByCode(
      null,
      { inviteCode },
      await ctxOf(joiner)
    );

    expect(String(joined._id)).toBe(String(family._id));
    expect(await User.findById(joiner._id)).toMatchObject({
      familyId: family._id,
      roleInFamily: "MEMBER",
    });
  });

  it("rejects a code past its expiry with INVITE_CODE_EXPIRED and does not join", async () => {
    const { inviteCode } = await Family.findById(family._id);
    await Family.updateOne(
      { _id: family._id },
      { inviteCodeExpires: new Date(Date.now() - 1000) }
    );

    await expect(
      joinFamilyByCodeResolver(null, { inviteCode }, await ctxOf(joiner))
    ).rejects.toMatchObject({ extensions: { code: "INVITE_CODE_EXPIRED" } });
    expect((await User.findById(joiner._id)).familyId).toBeFalsy();
  });

  it("rejects a code that has no expiry date", async () => {
    const { inviteCode } = await Family.findById(family._id);
    await Family.updateOne({ _id: family._id }, { inviteCodeExpires: null });

    await expect(
      joinFamilyByCodeResolver(null, { inviteCode }, await ctxOf(joiner))
    ).rejects.toMatchObject({ extensions: { code: "INVITE_CODE_EXPIRED" } });
  });

  it("rejects an unknown code as invalid", async () => {
    await expect(
      joinFamilyByCodeResolver(
        null,
        { inviteCode: "0123456789ABCDEF" },
        await ctxOf(joiner)
      )
    ).rejects.toMatchObject({ extensions: { code: "INVALID_INVITE_CODE" } });
  });
});
